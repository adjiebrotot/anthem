// Does the music play on when the page is out of sight? The real page of a piece, in Chromium with its tab really hidden
// (Playwright keeps its pages visible, so this drives the browser itself), and the browser's own rule for sound: only after a click.
//
//   node build/check-background.cjs [page folder ...]      (france)      --docs <folder>   another copy of docs/
//
// It looks at what a phone asks for: an <audio> element that plays with the orchestra, long and loud enough to make the
// page a player (Chrome and Safari over 5 s, Firefox over -72 dB), what the lock screen shows and its buttons, the
// system's own pause, and an audio context that was taken away and given back. It cannot put a phone to sleep: after a
// change to "in the background" in score.js, lock an iPhone and an Android phone while an anthem plays. About 50 s a page.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2), at = args.indexOf('--docs');
const DOCS = path.resolve(at < 0 ? path.join(__dirname, '../docs') : args.splice(at, 2)[1]);
const VEROVIO = path.join(__dirname, 'node_modules/verovio/dist/verovio-toolkit-wasm.js');
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.xml': 'text/xml', '.wasm': 'application/wasm', '.png': 'image/png' };
const wait = ms => new Promise(r => setTimeout(r, ms));

function serve(q, r) {
  const url = decodeURIComponent(q.url.split('?')[0]);
  let f = url === '/verovio.js' ? VEROVIO : path.join(DOCS, url);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  let body = fs.readFileSync(f);
  if (f.endsWith('/js/score.js')) {      // the player's own state, for the test, and Verovio from here
    const s = body.toString().replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/verovio@[^']+/, '/verovio.js'), end = s.lastIndexOf('})();');
    body = s.slice(0, end) + `window.player = { now: now, jump: jump, playing: playing, second: function () { return beatToSec(lastBeat); }, total: function () { return total; },
      get ctx() { return ctx; }, get synth() { return synthRef; }, get master() { return master; } };\n` + s.slice(end);
  }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  r.end(body);
}

// what the page hears of itself: the system's buttons, the place the synth reports, the loudness, the phrases sent to the voice
const SPY = `(() => {
  window.buttons = {}; window.phrases = 0; window.frames = 0;
  const set = MediaSession.prototype.setActionHandler, pos = MediaSession.prototype.setPositionState, post = Worker.prototype.postMessage;
  MediaSession.prototype.setActionHandler = function (n, f) { window.buttons[n] = f; return set.call(this, n, f); };
  MediaSession.prototype.setPositionState = function (p) { window.position = p; return pos.call(this, p); };
  Worker.prototype.postMessage = function (m, ...a) { if (m && m.type === 'phrase') window.phrases++; return post.call(this, m, ...a); };
  (function frame() { window.frames++; requestAnimationFrame(frame); })();
  window.listen = () => {
    const p = window.player, read = p.synth.handleMessages, a = p.ctx.createAnalyser(), b = new Float32Array(2048);
    p.master.connect(a);
    p.synth.handleMessages = function (list) {
      list.forEach(m => { if (m.type === 'sequencerReturn' && m.data.type === 'sync') window.heard = m.data.data; });
      a.getFloatTimeDomainData(b); window.loud = Math.max(window.loud || 0, ...b);
      return read.call(this, list);
    };
  };
  window.look = () => {
    const p = window.player, hum = document.querySelector('audio'), s = navigator.mediaSession, m = s.metadata, r = {
      hidden: document.hidden, playing: p.playing(), now: p.now(), lit: p.second(), heard: window.heard, loud: window.loud, frames: window.frames, phrases: window.phrases,
      ctx: p.ctx && p.ctx.state, hum: !!hum && !hum.paused, length: hum && hum.duration, state: s.playbackState, position: window.position,
      title: m && m.title, artist: m && m.artist, art: m && m.artwork[0].src.slice(0, 22), button: document.querySelector('.pl-play').getAttribute('aria-label'),
      buttons: Object.keys(window.buttons).sort().join(' ') };
    window.loud = 0; return r;
  };
})()`;

async function open() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anthem-'));
  const child = spawn(process.env.CHROMIUM_PATH || chromium.executablePath(), ['--headless=new', '--no-sandbox', '--no-first-run', '--remote-debugging-port=0',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, no) => { let b = ''; child.stderr.on('data', d => { const m = /ws:\/\/\S+/.exec(b += d); if (m) ok(m[0]); }); child.on('exit', () => no(new Error('Chromium did not start: ' + b))); });
  const socket = new WebSocket(url), calls = {}, broken = [];
  await new Promise(r => { socket.onopen = r; });
  let id = 0;
  socket.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') broken.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (calls[m.id]) { calls[m.id](m); delete calls[m.id]; }
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    calls[++id] = m => m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result);
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const close = async () => { child.removeAllListeners('exit'); const gone = new Promise(r => child.on('exit', r)); child.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); };
  return { send, close, broken };
}

async function check(base, folder, vocal) {
  const { send, close, broken } = await open();
  try {
    const page = (await send('Target.getTargets')).targetInfos.find(t => t.type === 'page').targetId;
    const session = (await send('Target.attachToTarget', { targetId: page, flatten: true })).sessionId;
    const run = async (code, userGesture = false) => {
      const r = await send('Runtime.evaluate', { expression: code, userGesture, awaitPromise: true, returnByValue: true }, session);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const until = async (code, what, ms = 60000) => { for (const t = Date.now(); !await run(code); await wait(100)) assert.ok(Date.now() - t < ms, `${what}: not in ${ms / 1000} s`); };
    const look = () => run('window.look()'), press = name => run(`window.buttons.${name}({ action: '${name}' })`);
    await send('Runtime.enable', {}, session);
    await send('Page.enable', {}, session);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: SPY + `;localStorage.setItem('am-vocal', '${vocal ? 1 : 0}')` }, session);
    await send('Page.navigate', { url: `${base}/${folder}/` }, session);
    await until(`!!document.querySelector('#scoreView svg .measure') && !!window.player`, 'the score');
    const other = (await send('Target.createTarget', { url: 'about:blank', background: true })).targetId;
    const hide = async () => { await send('Target.activateTarget', { targetId: other }); await until('document.hidden', 'hide the page', 5000); };
    const back = async () => { await send('Target.activateTarget', { targetId: page }); await until('!document.hidden', 'show the page', 5000); };
    const kept = async (what, ms) => {      // the music goes on in time and can be heard
      const a = await look(), t = Date.now();
      await wait(ms);
      const b = await look(), went = b.now - a.now, by = (Date.now() - t) / 1000;
      assert.ok(b.playing && Math.abs(went - by) < 0.4 && Math.abs(b.heard - b.now) < 1.6 && b.loud > 0.01, `${what}: the music plays on (${JSON.stringify({ went, by, b })})`);
      return { a, b };
    };

    // play is pressed and the page is left at once, while the orchestra is loading
    await run(`document.querySelector('.pl-play').click()`, true);
    await hide();
    await until('window.player.playing()', 'the first note, out of sight');
    await run('window.listen()');
    await wait(1500);
    let r = await look();
    console.log(folder, vocal ? 'with Vocal:' : 'orchestra:', r.title, '/', r.artist, '/', r.buttons);
    assert.ok(r.hidden && r.hum && r.length > 5 && r.state === 'playing' && r.ctx === 'running', `the page is a player to the system: ${JSON.stringify(r)}`);
    assert.ok(r.title && r.artist && r.art === 'data:image/png;base64,' && r.buttons === 'pause play seekbackward seekforward seekto', 'the lock screen has its name, flag and buttons');
    assert.ok(Math.abs(r.position.duration - await run('window.player.total()')) < 0.01 && r.position.playbackRate === 1, 'and the length of the song');
    const { a, b } = await kept('out of sight', vocal ? 25000 : 5000);
    assert.ok(b.frames - a.frames < 3, 'the page really was hidden');
    if (vocal) assert.ok(b.phrases > a.phrases, 'the voice gets its next lines');

    // the end, still out of sight: Repeat begins again
    await run('window.player.jump(window.player.total() - 2)');
    await wait(5500);
    r = await look();
    assert.ok(r.playing && r.now > 0.5 && r.now < 5 && r.hum, `Repeat, out of sight: ${JSON.stringify(r)}`);

    // back in sight the lit notes are where the music is
    await run('window.player.jump(20)');
    await wait(2500);
    await back();
    await wait(600);
    r = await look();
    assert.ok(r.playing && Math.abs(r.now - r.lit) < 1.5 && Math.abs(r.now - 23.1) < 1, `the score catches up: ${JSON.stringify(r)}`);

    if (!vocal) {
      // the buttons of the lock screen
      await hide();
      await press('pause');
      r = await look();
      assert.ok(!r.playing && !r.hum && r.state === 'paused' && r.button === 'Play', `its Pause: ${JSON.stringify(r)}`);
      await until(`window.player.ctx.state === 'suspended'`, 'the audio sleeps', 6000);
      await run('window.buttons.seekto({ seekTime: 40 })');
      await press('play');
      await wait(1200);
      r = await look();
      assert.ok(r.playing && r.hum && r.ctx === 'running' && r.now > 40.5 && r.now < 41.8, `a move and Play: ${JSON.stringify(r)}`);
      await kept('after its Play', 2500);
      await press('seekbackward');
      assert.ok(Math.abs((await look()).now - r.now + 7.4) < 1.5, 'ten seconds back');
      // pause and play again before the audio is asleep, right at that moment
      await press('pause'); await wait(2990); await press('play'); await wait(2500);
      assert.ok((await look()).playing, 'Play as the audio falls asleep');
      await kept('after that', 2500);

      // the system stops the element (a call) and lets it go on
      await run(`document.querySelector('audio').pause()`);
      await wait(300);
      r = await look();
      assert.ok(!r.playing && r.state === 'paused', 'the system pauses the orchestra');
      await run(`document.querySelector('audio').play()`);
      await wait(1200);
      await kept('after a call', 2500);

      // its pause went to the audio itself
      await run('window.player.ctx.suspend()');
      await wait(1500);
      r = await look();
      assert.ok(!r.playing && !r.hum && r.button === 'Play', 'the audio was stopped: so is the player');
      await back();
      await wait(1000);
      assert.ok(!(await look()).playing, 'and it stays so');
      await press('play');
      await wait(1000);
      await kept('played again', 2500);

      // an old iPhone: the audio is taken while the page is away, and comes back with it
      await hide();
      await run(`(() => { const c = window.player.ctx, on = c.resume; c.suspend(); Object.defineProperty(c, 'state', { configurable: true, get: () => 'interrupted' });
        c.resume = () => { delete c.state; delete c.resume; return on.call(c); }; })()`);
      await wait(2500);
      r = await look();
      assert.ok(!r.playing && !r.hum && r.state === 'paused', 'no silent player on the lock screen');
      await back();
      await wait(1500);
      await kept('back with the audio', 2500);

      // Repeat off: the end lets everything go
      await run(`document.querySelector('.pl-repeat').click(); window.player.jump(window.player.total() - 1)`);
      await wait(2500);
      r = await look();
      assert.ok(!r.playing && !r.hum && r.state === 'paused' && r.now === 0, `the end: ${JSON.stringify(r)}`);
    }
    assert.deepEqual(broken, [], 'no error on the page');
  } finally { await close(); }
}

(async () => {
  assert.ok(fs.existsSync(VEROVIO), 'no Verovio: cd build && npm install');
  const server = http.createServer(serve);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const f of args.length ? args : ['france']) await Promise.all([check(base, f, false), check(base, f, true)]);     // a browser each
  server.close();
  console.log('background ok');
  process.exit(0);
})().catch(e => { console.error(e.message || e); process.exit(1); });
