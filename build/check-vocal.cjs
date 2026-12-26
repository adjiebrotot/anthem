// Serve docs/ with python3 -m http.server -d docs 8765, then run node build/check-vocal.cjs [base URL].
// Uses Playwright like render.cjs. Set CHROMIUM_PATH to use a system Chromium.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

// Compare the real planner's messages for identical syllables with and without
// English diction. Keep this independent of audio hardware and worker timing.
async function checkDiction(page) {
  const [plain, english] = await page.evaluate(async () => {
    const { createVoice } = await import('/assets/js/vocal.js');
    const ctx = new AudioContext();
    const say = { text: 'say', onset: [{ ipa: 's' }], nucleus: { ipa: 'eɪ' }, coda: [], wordEnd: true };
    const king = { ...say, text: 'king', onset: [{ ipa: 'k' }], nucleus: { ipa: 'ɪ' }, coda: [{ ipa: 'ŋ' }], phraseEnd: true };
    const oh = { ...say, text: 'oh', onset: [], nucleus: { ipa: 'oʊ' } };
    const notes = [[1, 1.5, 62, say], [2.5, 1.5, 64, king], [4, 1, 62, oh]];
    const results = [];
    for (const lang of ['none', 'en']) {
      const data = URL.createObjectURL(new Blob([JSON.stringify({ body: { female: 1, child: 0 }, lang, notes })]));
      const voice = await createVoice({ ctx, out: ctx.destination, data, beatToSec: b => b,
        wasm: '/assets/js/vendor/chimera/chimera.wasm', worklet: '/assets/js/voice-worklet.js' });
      URL.revokeObjectURL(data);
      const plans = [];
      const post = MessagePort.prototype.postMessage;
      try {
        MessagePort.prototype.postMessage = function (m, ...args) {
          if (m.type === 'phrase') plans.push(m);
          return post.call(this, m, ...args);
        };
        voice.play(0, 1);
      } finally {
        MessagePort.prototype.postMessage = post;
        voice.close();
      }
      const gestures = plans.flatMap(p => p.gestures.map(g => ({ ...g, start: p.t + g.t0, end: p.t + g.t1 })));
      const vowel = ipa => gestures.find(g => g.label === ipa);
      results.push({
        jaw: vowel('e').targets.jaw, glide: vowel('i').start,
        gap: vowel('o').start - gestures.find(g => g.label === 'breath').end,
        next: vowel('o').start
      });
    }
    await ctx.close();
    return results;
  });
  console.log('diction', { plain, english });
  assert.ok(english.jaw > plain.jaw && english.glide === plain.glide, 'open the vowel and preserve its glide');
  assert.ok(english.gap > plain.gap && english.next === plain.next, 'leave a breath without moving the next vowel');
}

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.text().startsWith('voice')) errors.push(m.text()); });
    // Only load the singer, with no sequencer, score renderer or third-party scripts.
    const base = process.argv[2] || 'http://localhost:8765';
    await page.goto(new URL('/assets/js/vocal.js', base).href);
    await checkDiction(page);
    for (const female of [0, 1]) {
      const result = await page.evaluate(async female => {
        const { createVoice } = await import('/assets/js/vocal.js');
        const hz = female ? 44100 : 48000;
        const ctx = new AudioContext({ sampleRate: hz });
        await ctx.resume();
        // Track the rendered backing buffers separately from the lead worklet.
        let blocks = 0;
        const createSource = ctx.createBufferSource.bind(ctx);
        ctx.createBufferSource = () => {
          const source = createSource(), start = source.start.bind(source);
          source.start = (...args) => { blocks++; start(...args); };
          return source;
        };
        const left = new Float32Array(7 * hz), right = new Float32Array(7 * hz);
        const capture = ctx.createScriptProcessor(2048, 2, 2);
        const pitch = female ? 63 : 55;
        const la = { text: 'la', onset: [{ ipa: 'l' }], nucleus: { ipa: 'a', stress: 1 }, coda: [], wordEnd: true };
        const hold = { ...la, text: '~', onset: [], melisma: true };
        const notes = [[0.8, 0.8, pitch, la], [1.6, 0.8, pitch + 2, hold], [3, 1.8, pitch, la]];
        const data = URL.createObjectURL(new Blob([JSON.stringify({ body: { female, child: 0 }, notes })]));
        const voice = await createVoice({ ctx, out: capture, data, beatToSec: b => b,
          wasm: '/assets/js/vendor/chimera/chimera.wasm', worklet: '/assets/js/voice-worklet.js' });
        URL.revokeObjectURL(data);

        // Capture at playback speed so the worklet receives messages between quanta.
        capture.connect(ctx.destination);
        const start = ctx.currentTime;
        voice.play(0, 1);
        let stopped = false, jumped = false, beforeJump;
        const Worker = window.Worker;
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('no complete audio capture')), 20000);
          let offset = 0;
          capture.onaudioprocess = e => {
            const count = Math.min(left.length - offset, e.inputBuffer.length);
            left.set(e.inputBuffer.getChannelData(0).subarray(0, count), offset);
            right.set(e.inputBuffer.getChannelData(1).subarray(0, count), offset);
            offset += count;
            if (!stopped && ctx.currentTime - start >= 3.4) {
              voice.stop();
              stopped = true;
            }
            if (!jumped && ctx.currentTime - start >= 4.8) {
              // Simulate a blocked worker and seek to the second phrase at half speed.
              beforeJump = blocks;
              window.Worker = undefined;
              voice.play(2.5, 0.5);
              jumped = true;
            }
            if (offset >= left.length) { clearTimeout(timer); resolve(); }
          };
        });
        voice.close();
        window.Worker = Worker;
        await ctx.close();
        function rms(start, end) {
          const samples = left.subarray(hz * start, hz * end);
          return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
        }
        return {
          clean: [left, right].every(ch => ch.every(v => Math.abs(v) < 1)),
          stereo: left.some((v, i) => Math.abs(v - right[i]) > 0.0001),
          lead: rms(0, 0.4), sustain: rms(1.8, 2), release: rms(2.32, 2.4),
          next: rms(3.1, 3.3), stopped: rms(4.2, 4.7),
          blocks, beforeJump, gap: rms(5.1, 5.4), resumed: rms(6.1, 6.6)
        };
      }, female);
      console.log(female ? 'female' : 'male', result);
      assert.deepEqual(errors, []);
      assert.ok(result.clean && result.stereo, 'expected unclipped stereo audio');
      assert.ok(result.lead === 0 && result.next > 0.01, 'check phrase timing');
      assert.ok(result.release > 0.01 && result.sustain > 1.1 * result.release, 'expected a tapered held vowel');
      assert.ok(result.beforeJump > 1 && result.blocks === result.beforeJump, 'expected backing only before seek');
      assert.ok(result.gap < 0.0001 && result.resumed > 0.01, 'expected lead at the new tempo without worker');
      assert.ok(result.stopped < 0.00001, 'expected silence after stop and room decay');
    }
  } finally {
    await browser.close();
  }
}

check().catch(err => { console.error(err); process.exitCode = 1; });
