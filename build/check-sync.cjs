// Does the cursor keep up with the orchestra? The real page of a piece, in Chromium with the processor slowed down 4 times
// (about a phone): the lit notes against the place in the music that the synth itself reports from the audio thread.
//
//   node build/check-sync.cjs                      the two biggest scores of the site
//   node build/check-sync.cjs pla-march ...        these page folders (add.py does it for every new piece)
//   --docs <folder>   another copy of docs/        --slow <times>   how much slower (4)
//
// The other half, whether the score and the MIDI agree at all: check.py sync. Uses Playwright like render.cjs; Verovio
// comes from build/node_modules. About 20 s a page.
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const option = (name, other) => { const i = args.indexOf(name); return i < 0 ? other : args.splice(i, 2)[1]; };
const DOCS = path.resolve(option('--docs', path.join(__dirname, '../docs'))), SLOW = +option('--slow', 4);
const VEROVIO = path.join(__dirname, 'node_modules/verovio/dist/verovio-toolkit-wasm.js');
// what must hold (ms, frames a second). Before the fix of 2026-12-28 PLA March had a clock 437 ms late and 2 frames a second
const CLOCK = 40, LIT = 150, FRAMES = 10;

function biggest(n) {
  const score = f => { const h = fs.readFileSync(f, 'utf8'); return h.includes('id="scoreView"') && /data-src="([^"]+)"/.exec(h); };
  return fs.readdirSync(DOCS).map(d => [d, path.join(DOCS, d, 'index.html')]).filter(([, f]) => fs.existsSync(f))
    .map(([d, f]) => { const m = score(f); return [d, m ? fs.statSync(path.join(DOCS, m[1])).size : 0]; })
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.xml': 'text/xml', '.wasm': 'application/wasm' };
function swap(text, from, to) { assert.equal(text.split(from).length, 2, `check-sync.cjs must change with the site: no single ${from}`); return text.replace(from, () => to); }
function serve(q, r) {
  let f = path.join(DOCS, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(DOCS)) { r.writeHead(403); r.end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  let body = fs.readFileSync(f);
  // the player's own state, for the test
  if (f.endsWith('/js/score.js')) {
    const s = body.toString(), end = s.lastIndexOf('})();');
    body = s.slice(0, end) + `window.player = { now: now, jump: jump, playing: playing, second: function () { return beatToSec(lastBeat); },
      get ctx() { return ctx; }, get synth() { return synthRef; } };\n` + s.slice(end);
  }
  // the synth says where it is ten times a second, with the audio thread's own time
  if (f.endsWith('spessasynth_processor.min.js')) {
    body = swap(swap(body.toString(), 'id:s},currentTime:t})', 'id:s},currentTime:t,heard:globalThis.currentTime})'), 't-this.lastSequencerSync>', '10*(t-this.lastSequencerSync)>');
  }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  r.end(body);
}

async function check(browser, base, folder) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await context.newPage(), broken = [];
  page.on('pageerror', e => broken.push(e.message));
  await page.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    return /\/verovio@[\d.]+\/dist\/verovio-toolkit-wasm\.js$/.test(u) ? r.fulfill({ path: VEROVIO, contentType: 'text/javascript' }) : r.abort();
  });
  await page.goto(`${base}/${folder}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#scoreView svg', { timeout: 60000 });
  await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  await page.click('.pl-play');
  await page.waitForFunction(() => window.player.playing(), null, { timeout: 60000 });
  await page.evaluate(() => {
    const p = window.player, read = p.synth.handleMessages;
    let last = null;
    p.synth.handleMessages = function (list) {
      list.forEach(m => { if (m.type === 'sequencerReturn' && m.data.type === 'sync') last = [m.heard, m.data.data]; });
      return read.call(this, list);
    };
    window.measure = async (ms, rate) => {
      const clock = [], lit = [], t0 = performance.now();
      last = null;
      while (performance.now() - t0 < ms) {
        await new Promise(requestAnimationFrame);
        if (!last) continue;
        const music = last[1] + (p.ctx.currentTime - last[0]) * rate;
        clock.push((music - p.now()) * 1000); lit.push((music - p.second()) * 1000);
      }
      const at = (a, q) => Math.round(a.sort((x, y) => x - y)[Math.floor(q * (a.length - 1))]);
      return { clock: [at(clock, 0.05), at(clock, 0.5), at(clock, 0.95)], lit: at(lit, 0.95), frames: Math.round(clock.length / ms * 1000) };
    };
  });
  const rows = [], pause = ms => page.waitForTimeout(ms);
  const measure = async (what, rate = 1) => { await pause(700); rows.push({ what, ...await page.evaluate(([ms, rate]) => window.measure(ms, rate), [2500, rate]) }); };
  await measure('from the top');
  await page.evaluate(() => window.player.jump(40.3));
  await measure('after a jump');
  await page.click('.pl-play');
  await pause(300);
  await page.evaluate(() => window.player.jump(20.123));
  await page.click('.pl-play');
  await measure('moved while paused');
  await page.selectOption('.pl-speed', '0.75');
  await measure('at speed 0.75', 0.75);
  await context.close();
  const bad = rows.filter(r => r.clock.some(x => Math.abs(x) > CLOCK) || r.lit > LIT || r.frames < FRAMES);
  console.log(`${folder}: ${bad.length || broken.length ? 'THE CURSOR FALLS BEHIND' : 'ok'}`);
  rows.forEach(r => console.log(`  ${r.what.padEnd(20)} clock behind the music by ${r.clock.join(' / ')} ms, lit notes by up to ${r.lit} ms, ${r.frames} frames a second${bad.includes(r) ? '  <--' : ''}`));
  broken.forEach(m => console.log('  error on the page:', m));
  return !bad.length && !broken.length;
}

(async () => {
  assert.ok(fs.existsSync(VEROVIO), 'no Verovio: cd build && npm install');
  const folders = args.length ? args : biggest(2);
  const server = http.createServer(serve);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let ok = true;
  for (const f of folders) ok = await check(browser, `http://127.0.0.1:${server.address().port}`, f) && ok;     // one at a time: they are measured
  await browser.close();
  server.close();
  console.log(ok ? `cursor ok (processor ${SLOW} times slower; ${CLOCK} ms, ${LIT} ms and ${FRAMES} frames a second are the limits)` : 'the cursor does not keep up with the music');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
