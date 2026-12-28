// Serve docs/ with python3 -m http.server -d docs 8765, then run node build/check-vocal.cjs [base URL [chiaki: the second singer alone]].
// Uses Playwright like render.cjs. Set CHROMIUM_PATH to use a system Chromium.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { chromium } = require('playwright');

// The audio thread's half of voice-worklet.js on its own, with no WebAssembly: it may only mix finished samples,
// since the orchestra needs that thread. Blocks meet without a seam, late ones and holes are eased, a stop fades.
function checkMixer() {
  const src = fs.readFileSync(path.join(__dirname, '../docs/assets/js/voice-worklet.js'), 'utf8');
  let Voice;
  const env = vm.createContext({ sampleRate: 48000, currentFrame: 0, WebAssembly: undefined,
    AudioWorkletProcessor: class { constructor() { this.port = {}; } }, registerProcessor: (name, c) => { Voice = c; } });
  vm.runInContext(src, env);
  const v = new Voice(), send = data => v.port.onmessage({ data });
  const play = frames => {
    const out = [];
    for (let i = 0; i < frames; i += 128, env.currentFrame += 128) { const ch = new Float32Array(128); v.process([], [[ch]]); out.push(...ch); }
    return out;
  };
  const block = (part, frame, n, more, gain = 1) => ({ type: 'pcm', run: 1, part, frame, more, gain, pcm: new Float32Array(n).fill(0.5) });
  play(256);
  send({ type: 'anchor', run: 1 });
  send(block('lead', 100, 300, true)); send(block('lead', 400, 1000, false)); send(block('second', 512, 256, false, 0.5));
  let o = play(1536);
  assert.ok(o.slice(0, 100).every(x => x === 0) && o.slice(100, 512).every(x => x === 0.5), 'blocks meet without a seam');
  assert.ok(o.slice(512, 768).every(x => x === 0.75) && o.slice(1400).every(x => x === 0), 'both singers are mixed');
  send(block('lead', 1500, 700, true));     // 36 frames late, and nothing follows it
  o = play(768);
  const steps = o.slice(1).map((x, i) => Math.abs(x - o[i]));
  assert.ok(o[0] === 0 && Math.max(...o) === 0.5 && Math.max(...steps) < 0.01, 'ease in a late block and out before a hole');
  send(block('lead', 2304, 48000, true));
  play(256);
  send({ type: 'stop' }); send(block('lead', 2560, 48000, true));
  o = play(2048);
  assert.ok(o[0] > 0.45 && o[960] > 0.2 && o[960] < 0.3 && o.slice(1920).every(x => x === 0), 'a stop fades in 40 ms');
  console.log('mixer ok');
}

// The player on a real page: with Vocal on, both singers are warm before the first note, and the audio clock keeps
// its pace from that note on (it raced when the audio thread had been held).
async function checkPlayer(browser, base) {
  const page = await (await browser.newContext()).newPage();
  await page.route(u => u.host !== new URL(base).host, r => r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('am-vocal', '1');
    window.log = [];
    const Context = window.AudioContext, Hired = window.Worker, post = MessagePort.prototype.postMessage;
    window.AudioContext = class extends Context { constructor(...a) { super(...a); window.ctx = this; } };
    window.Worker = class extends Hired { constructor(...a) { super(...a); this.addEventListener('message', e => { if (e.data.type === 'ready') window.log.push('ready'); }); } };
    MessagePort.prototype.postMessage = function (m, ...a) {
      const name = m && m.type === 'anchor' ? 'anchor' : m && m.data && m.data.type === 'play' ? 'play' : '';
      if (name) { window.log.push(name); window.t0 = window.t0 || [performance.now() / 1000, window.ctx.currentTime]; }
      return post.call(this, m, ...a);
    };
  });
  await page.goto(new URL('/france/', base).href);
  await page.click('.pl-play');
  await page.waitForFunction(() => window.t0 && performance.now() / 1000 - window.t0[0] > 2, null, { timeout: 30000 });
  const r = await page.evaluate(() => ({ log: window.log, pace: (window.ctx.currentTime - window.t0[1]) / (performance.now() / 1000 - window.t0[0]) }));
  // Shut down the orchestra and both singer workers before testing a new performance.
  await page.context().close();
  console.log('player', r);
  assert.deepEqual(r.log, ['ready', 'ready', 'play', 'anchor'], 'load both singers before the first note, and start them once');
  assert.ok(Math.abs(r.pace - 1) < 0.1, 'the audio clock keeps its pace from the first note');
}

// The player with CHiAKi picked and not ready: the orchestra plays, CHIMERA is not even loaded, and the player says why
// there is no voice. The same when CHiAKi's files cannot be had, and Vocal is off after a tab that died while it started.
async function checkUnready(browser, base) {
  async function visit(how) {
    const page = await (await browser.newContext()).newPage(), asked = [];
    page.on('request', r => asked.push(r.url()));
    await page.route(u => u.host !== new URL(base).host, r => r.abort());
    await page.route('**/assets/chiaki/manifest.json*', r => how === 'lost' ? r.abort() : r.continue());
    await page.addInitScript(how => {
      const S = { 'am-vocal': '1', 'am-singer': 'chiaki', ...(how === 'died' ? { 'am-chiaki-try': '1' } : {}) };
      Object.keys(S).forEach(k => localStorage.setItem(k, S[k]));
      const Hired = window.Worker;
      window.hired = [];
      // the voice's download never ends
      window.Worker = class { constructor(url, o) {
        window.hired.push(String(url));
        if (!String(url).includes('chiaki')) return new Hired(url, o);
        setTimeout(() => this.onmessage({ target: this, data: { type: 'load', done: 5e6, total: 112e6 } }), 50);
      } postMessage() {} terminate() {} };
    }, how);
    await page.goto(new URL('/france/', base).href);
    const title = () => page.textContent('.pl-title'), opened = await title();
    await page.click('.pl-play');
    const said = new Set();
    for (const t0 = Date.now(); Date.now() - t0 < 30000 && await page.textContent('.pl-cur') < '0:03'; await page.waitForTimeout(100)) said.add(await title());
    const end = { opened, said: [...said], cur: await page.textContent('.pl-cur'), hired: await page.evaluate(() => window.hired),
      chimera: asked.filter(u => u.includes('chimera')).length, vocal: await page.getAttribute('.pl-vocal', 'aria-pressed'), singer: await page.inputValue('.pl-singer') };
    await page.context().close();
    return end;
  }
  const r = { slow: await visit('slow'), lost: await visit('lost'), died: await visit('died') };
  console.log('CHiAKi not ready', JSON.stringify(r));
  Object.values(r).forEach(x => assert.ok(x.cur >= '0:03' && !x.chimera && !x.hired.some(u => !u.includes('chiaki')) && x.singer === 'chiaki', 'the orchestra plays, and CHIMERA does not sing for CHiAKi'));
  assert.ok(r.slow.said.some(t => t.includes('on the way: 5 of 112 MB')) && r.slow.vocal === 'true', 'say that it is downloading');
  assert.ok(r.lost.said.some(t => t.includes('could not sing here')), 'say that it could not be had');
  assert.ok(r.died.opened.includes('Vocal is off') && r.died.vocal === 'false' && !r.died.hired.length, 'a tab that died opens with Vocal off');
}

// CHiAKi, the second singer, with a Worker that sings nothing real (no download, no graphics card): nobody
// sings while the models load, CHiAKi comes in between two lines and keeps the song, its sound starts where the line does, a line
// sung once is there on the next visit with no Worker at all, a graphics card that fails is
// followed by the processor, and when the Worker fails the music goes on without a voice.
async function checkChiaki(page) {
  const r = await page.evaluate(async () => {
    const { createVoice, retire } = await import('/assets/js/chiaki.js'), { phrasesOf } = await import('/assets/js/vocal.js');
    const ctx = new AudioContext(), wait = ms => new Promise(done => setTimeout(done, ms));
    const src = `let slow = 0, bad; onmessage = async e => { const m = e.data, wait = ms => new Promise(done => setTimeout(done, ms));
      if (m.type === 'load') { const part = new URLSearchParams(location.hash.slice(1)); slow = +part.get('slow'); bad = part.get('card') && m.gpu !== false;
        postMessage({ type: 'load', done: 50e6, total: 112e6 }); await wait(+part.get('load'));
        if (part.get('fail')) { postMessage({ type: 'error', message: 'a test' }); return; }
        postMessage({ type: 'load', done: 112e6, total: 112e6 }); await wait(100); postMessage({ type: 'ready', gpu: !!bad }); }
      else if (bad) postMessage({ type: 'failed', id: m.id, message: 'no sound came out' });
      else { let s = 0; m.notes.forEach(n => { s += n[0]; }); await wait(slow * s * 1000);
        const pcm = new Int16Array(Math.round((s + 0.7) * m.rate)).fill(8000);
        postMessage({ type: 'sung', id: m.id, pcm, lead: 0.2, took: slow * s, seconds: s }, [pcm.buffer]); } };`;
    const file = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const la = { text: 'la', onset: [{ ipa: 'l' }], nucleus: { ipa: 'a' }, coda: [], wordEnd: true };
    // six lines of 1.5 s, one every 2 s
    const notes = [0, 1, 2, 3, 4, 5].flatMap(i => [[1 + 2 * i, 0.7, 60 + i, la], [1.7 + 2 * i, 0.8, 62, { ...la, phraseEnd: true }]]);
    const data = URL.createObjectURL(new Blob([JSON.stringify({ body: { female: 1, child: 0 }, lang: 'es', notes })]));
    let hired = 0;
    const Hired = window.Worker, post = MessagePort.prototype.postMessage;
    window.Worker = class extends Hired { constructor(...a) { super(...a); hired++; } };
    let blocks = [], anchor = 0;
    MessagePort.prototype.postMessage = function (m, ...a) {
      if (m && m.type === 'anchor') anchor = ctx.currentTime;
      if (m && m.type === 'pcm') blocks.push([m.part, m.frame / ctx.sampleRate]);
      return post.call(this, m, ...a);
    };
    async function visit(how, seconds, rate = 1) {
      blocks = []; hired = 0;
      const told = [], who = [];
      const voice = await createVoice({ ctx, out: ctx.destination, volume: 0.5, worklet: '/assets/js/voice-worklet.js', worker: file + how,
        words: '/assets/js/chiaki-words.js', manifest: '/assets/chiaki/manifest.json', data, beatToSec: b => b, phrasesOf,
        at: () => 0, rate: () => rate, tell: t => t && told.push(t) });
      const t0 = ctx.currentTime;
      voice.play(0, rate);
      while (ctx.currentTime - t0 < seconds) { voice.tick(); who.push(voice.who); await wait(20); }
      const end = { told, who: who.filter((x, i) => x !== who[i - 1]), hired, blocks: blocks.map(b => b[1]) };
      voice.close(); retire();
      return end;
    }
    await caches.delete('chiaki-sung');
    localStorage.removeItem('am-chiaki-pace');
    const out = { first: await visit('#load=1500&slow=0.3', 13) };
    await wait(300);
    out.again = await visit('#load=1500&slow=0.3', 3);
    out.faster = await visit('#load=300&slow=0.1', 4, 1.25);
    await caches.delete('chiaki-sung');
    out.failed = await visit('#load=1200&fail=1', 4);
    out.card = await visit('#load=100&slow=0.1&card=1', 6);
    out.card.kept = localStorage.getItem('am-chiaki-nogpu');
    await caches.delete('chiaki-sung');
    ['am-chiaki', 'am-chiaki-nogpu', 'am-chiaki-pace', 'am-chiaki-try'].forEach(k => localStorage.removeItem(k));
    window.Worker = Hired; MessagePort.prototype.postMessage = post;
    await ctx.close();
    return out;
  });
  console.log('CHiAKi', JSON.stringify(r));
  const { first, again, faster, failed, card } = r, near = (x, y) => Math.abs(x - y) < 0.02;
  assert.deepEqual(first.who, ['', 'CHiAKi'], 'nobody sings until CHiAKi is ready, and CHiAKi comes in once');
  assert.ok(first.told[0].includes('on the way') && first.hired === 1, 'say that it is downloading');
  assert.ok(first.blocks.length >= 3 && first.blocks.every((b, i) => near(b, 0.8 + 2 * (i + 6 - first.blocks.length))), 'each line starts on its beat, less its lead');
  assert.ok(again.hired === 0 && !again.told.length && again.who[0] === 'CHiAKi' && near(again.blocks[0], 0.8), 'a song sung before needs no models');
  assert.ok(faster.blocks.length && faster.blocks.every(b => near(((b + 0.2) * 1.25 - 1) / 2 % 1, 0) || near(((b + 0.2) * 1.25 - 1) / 2 % 1, 1)), 'another speed, still on the beat');
  assert.ok(failed.who.length === 1 && failed.who[0] === '' && !failed.blocks.length && failed.told.some(t => t.includes('could not sing here')), 'nobody sings when CHiAKi fails, and the player says so');
  assert.ok(card.hired === 2 && card.kept && card.who.at(-1) === 'CHiAKi' && !card.told.some(t => t.includes('could not')), 'a graphics card that fails is followed by the processor');
}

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
      const post = Worker.prototype.postMessage;
      try {
        Worker.prototype.postMessage = function (m, ...args) {
          if (m.type === 'phrase' && m.part === 'lead') plans.push(m);
          return post.call(this, m, ...args);
        };
        voice.play(0, 1);
        // the singer gets its next phrase when it has sung the last
        for (let i = 0; i < 100 && !plans.some(p => p.gestures.some(g => g.label === 'o')); i++) await new Promise(r => setTimeout(r, 50));
      } finally {
        Worker.prototype.postMessage = post;
        voice.close();
      }
      const gestures = plans.flatMap(p => p.gestures.map(g => ({ ...g, start: p.frame / ctx.sampleRate + g.t0, end: p.frame / ctx.sampleRate + g.t1 })));
      const vowel = ipa => gestures.find(g => g.label === ipa);
      const inhale = vowel('inhale'), breath = vowel('breath'), pitch = vowel('pitch');
      results.push({
        jaw: vowel('e').targets.jaw, glide: vowel('i').start,
        intake: inhale && inhale.targets.breath < 0 && inhale.end + inhale.rampOut <= breath.start - breath.rampIn,
        approach: vowel('approach').targets.f0 < pitch.targets.f0,
        swell: vowel('swell').targets.jaw > vowel('e').targets.jaw,
        gap: vowel('o').start - breath.end,
        next: vowel('o').start
      });
    }
    await ctx.close();
    return results;
  });
  console.log('diction', { plain, english });
  assert.ok(english.intake && english.approach && english.swell, 'inhale before the onset, ease into pitch and open the vowel');
  assert.ok(english.jaw > plain.jaw && english.glide === plain.glide, 'open the vowel and preserve its glide');
  assert.ok(english.gap > plain.gap && Math.abs(english.next - plain.next) < 1e-4, 'leave a breath without moving the next vowel');
}

async function check() {
  checkMixer();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.text().startsWith('voice')) errors.push(m.text()); });
    // Only load the singer, with no sequencer, score renderer or third-party scripts.
    const base = process.argv[2] || 'http://localhost:8765';
    await page.goto(new URL('/assets/js/vocal.js', base).href);
    if (process.argv[3] === 'chiaki') { await checkChiaki(page); await checkUnready(browser, base); return; }
    await checkDiction(page);
    await checkChiaki(page);
    await checkPlayer(browser, base);
    await checkUnready(browser, base);
    for (const female of [0, 1]) {
      const result = await page.evaluate(async female => {
        const { createVoice } = await import('/assets/js/vocal.js');
        const hz = female ? 44100 : 48000;
        const ctx = new AudioContext({ sampleRate: hz });
        await ctx.resume();
        // Count the second singer's blocks that go to the audio thread. Once `slow`, its worker gets each phrase late.
        let blocks = 0, slow = false;
        const toThread = MessagePort.prototype.postMessage, toWorker = Worker.prototype.postMessage;
        MessagePort.prototype.postMessage = function (m, ...args) {
          if (m && m.type === 'pcm' && m.part === 'second') blocks++;
          return toThread.call(this, m, ...args);
        };
        Worker.prototype.postMessage = function (m, ...args) {
          if (slow && m.type === 'phrase' && m.part === 'second') setTimeout(() => toWorker.call(this, m, ...args), 1500);
          else toWorker.call(this, m, ...args);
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
              // Seek to the second phrase at half speed, with a second singer that cannot keep up.
              beforeJump = blocks;
              slow = true;
              voice.play(2.5, 0.5);
              jumped = true;
            }
            if (offset >= left.length) { clearTimeout(timer); resolve(); }
          };
        });
        voice.close();
        MessagePort.prototype.postMessage = toThread;
        Worker.prototype.postMessage = toWorker;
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
      assert.ok(result.beforeJump > 1 && result.blocks === result.beforeJump, 'expected the second singer only before the seek');
      assert.ok(result.gap < 0.0001 && result.resumed > 0.01, 'expected the lead alone at the new tempo');
      assert.ok(result.stopped < 0.00001, 'expected silence after stop and room decay');
    }
  } finally {
    await browser.close();
  }
}

check().catch(err => { console.error(err); process.exitCode = 1; });
