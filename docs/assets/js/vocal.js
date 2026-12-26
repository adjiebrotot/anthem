/* Anthem Madness: the voice that sings the melody with the orchestra (the Vocal button), and the Voice staff with the
   words that the score shows while it sings.

   The voice is CHIMERA (github.com/jamesondh/chimera-vocal-synth, MIT): a physical model of the human airway,
   compiled to wasm (/assets/js/vendor/chimera/chimera.wasm). Here, on the main thread, it plans each
   phrase (planSong: the syllables of build/vocal.mjs on their notes, timed by the orchestra MIDI's tempo map and the
   player's speed). Two Workers (voice-worklet.js) sing the plans ahead of the music, the lead and the other register
   an octave apart, and the AudioWorklet of the same file only plays their samples on the orchestra's AudioContext: the
   orchestra needs the audio thread for itself. createVoice() is done when both singers are warm, so the player waits
   for it as it does for the orchestra's samples. play() anchors the music's clock (call it in the same task as the
   sequencer's play, jump or speed change); a jump or a new speed sings again from there. score.js imports this
   module the first time the reader turns Vocal on. */

var PRE = 0.4;          // a phrase's plan starts this long (s) before its first beat: room for its first consonants
var AHEAD = 20;         // phrases are sung this far (s) ahead of the music
var VOICE_DB = -14;     // both sections together sit under the orchestra at the slider midpoint
var VIBRATO = 31;       // maximum depth in cents, reserved for longer vowels
var STEADY = 1.16;      // compensate for the cut in the vowel band

/* ------------------------------------------------------------------ the singer */

var engines = new Map();

function connectSinger(ctx, node, gain) {
  // Ease the strong vowel resonance without dulling consonants. Keep the direct path
  // delay-free so the singer still follows the orchestra on jumps and tempo changes.
  var tone = ctx.createBiquadFilter(), expression = ctx.createGain();
  tone.type = 'peaking';
  tone.frequency.value = 820;
  tone.Q.value = 0.85;
  tone.gain.value = -3.0;
  node.connect(tone).connect(expression);

  // Keep a clear, centered attack. Spread the sustained sound with short delays
  // that drift independently in pitch, at breathing and vibrato rates.
  var group = ctx.createGain(), lead = ctx.createGain();
  lead.gain.value = 0.63;
  var air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 4600;
  air.gain.value = 5;
  expression.connect(air).connect(lead).connect(group);
  var delays = [], waves = [];
  function modulate(param, rate, depth) {
    var wave = ctx.createOscillator(), amount = ctx.createGain();
    wave.frequency.value = rate;
    amount.gain.value = depth;
    wave.connect(amount).connect(param);
    wave.onended = function () { amount.disconnect(); };
    wave.start();
    waves.push(wave);
  }
  function spread() {
    delays.forEach(function (echo, i) {
      modulate(echo.delayTime, 0.65 + (i * 5 % 8) * 0.145, (i % 2 ? -1 : 1) * 0.00195);
      modulate(echo.delayTime, 4.65 + (i * 3 % 8) * 0.28, (i % 3 ? 1 : -1) * 0.00052);
    });
  }
  function stop() {
    waves.forEach(function (wave) { wave.stop(); });
    waves = [];
  }
  for (var i = 0; i < 8; i++) {
    var echo = ctx.createDelay(0.05), side = ctx.createStereoPanner(), mix = ctx.createGain();
    echo.delayTime.value = 0.008 + i * 0.0038;
    side.pan.value = (i % 2 ? 1 : -1) * (0.28 + i * 0.075);
    mix.gain.value = 0.30;
    expression.connect(echo).connect(side).connect(mix).connect(group);
    delays.push(echo);
  }
  var warmth = ctx.createBiquadFilter();
  warmth.type = 'highshelf';
  warmth.frequency.value = 2150;
  warmth.gain.value = -1.5;
  group.connect(warmth).connect(gain);

  // Quiet stereo reflections, with a short pre-delay to leave the diction clear.
  var room = ctx.createConvolver(), wet = ctx.createGain();
  var ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.65), ctx.sampleRate);
  var seed = 37;
  for (var channel = 0; channel < 2; channel++) {
    var samples = ir.getChannelData(channel);
    for (var j = Math.ceil(ctx.sampleRate * 0.022); j < samples.length; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[j] = (seed / 2147483648 - 1) * Math.exp(-4.15 * j / ctx.sampleRate);
    }
  }
  room.buffer = ir;
  wet.gain.value = 0.96;
  var shade = ctx.createBiquadFilter();
  shade.frequency.value = 4200;
  group.connect(shade).connect(room).connect(wet).connect(gain);
  return { envelope: expression.gain, start: spread, stop: stop };
}

// The planner runs at 60 bpm, so a beat here is one second at the chosen playback
// speed. Give a held vowel one swell even when it spans several notes (a melisma).
function shapeVowels(envelope, notes, start, english) {
  for (var i = 0; i < notes.length; i++) {
    var duration = notes[i].beats;
    // Close vowels carry less energy than open vowels in the English voice.
    var vowel = notes[i].syl.nucleus;
    var level = english && vowel && /^(i|u|ɪ|ɝ|eɪ)$/.test(vowel.ipa) ? 1.18 : 1;
    while (i + 1 < notes.length && notes[i + 1].syl.melisma) duration += notes[++i].beats;
    // Brief notes lose most of their energy to consonant closures.
    if (duration < 0.24) {
      envelope.setTargetAtTime(1.4 * level, Math.max(0, start - 0.028), 0.015);
      envelope.setTargetAtTime(STEADY, start + duration * 0.60, 0.015);
    } else if (duration >= 0.45) {
      envelope.setValueAtTime(STEADY, start);
      envelope.linearRampToValueAtTime(1.42 * level, start + duration * 0.42);
      envelope.linearRampToValueAtTime(STEADY, start + duration * 0.74);
      if (i === notes.length - 1 || notes[i].syl.phraseEnd) {
        // Taper into the breath, then recover in time for the next onset.
        envelope.linearRampToValueAtTime(0.69, start + duration);
        envelope.setTargetAtTime(STEADY, start + duration, 0.045);
      }
    }
    start += duration;
  }
}

// In CHIMERA, sustained English /eɪ/ and /oʊ/ can sound like /i/ and /u/.
// Lower the jaw and tongue for the first vowel, preserving the closing glide.
// Give /ɪ/ a little more room as well so it stays distinct from /i/.
function openEnglishVowel(g) {
  var t = g.targets;
  if (g.label === 'e') {
    t.jaw += 0.28;
    t.tbY -= 0.56;
    t.tbX -= 0.25;
    t.lipAp += 0.18;
  } else if (g.label === 'o') {
    t.jaw += 0.18;
    t.tbY -= 0.38;
    t.lipAp += 0.24;
    t.lipProt -= 0.45;
  } else if (g.label === 'ɪ') {
    t.jaw += 0.16;
    t.tbY -= 0.24;
    t.tbX -= 0.18;
  }
}

/** The song's lines: runs of notes sung in one breath (chiaki.js cuts the song the same way). A note that ends early for
 *  the breath after it is marked with a fifth value, 1. */
export function phrasesOf(notes, beatToSec, english) {
  // Treat short articulation gaps within a line as time for the next consonant.
  // Extend only the preceding vowel so the next beat stays put. Cut a long
  // run of notes at a line ending if possible, otherwise on a long note near
  // its middle. The engine takes at most 4,000 gestures per phrase.
  function markBreath(line) {
    var last = line.length - 1;
    line[last] = line[last].slice();
    line[last][4] = 1;
  }
  var phrases = [], cur = null, prevEnd = -1;
  notes.forEach(function (n) {
    if (!cur) { cur = []; phrases.push(cur); }
    else if (n[0] - prevEnd > 1e-3) {
      var last = cur.length - 1;
      if (!cur[last][3].phraseEnd && beatToSec(n[0]) - beatToSec(prevEnd) <= 0.16) {
        cur[last] = cur[last].slice();
        cur[last][1] = n[0] - cur[last][0];
      } else { cur = []; phrases.push(cur); }
    } else if (english && !n[3].melisma && cur[cur.length - 1][3].phraseEnd) {
      // A long line can run straight into the next one with no written rest.
      // Leave space after its final consonant, keeping the next attack on time.
      var end = beatToSec(prevEnd);
      if (end - beatToSec(cur[0][0]) >= 3 && end - beatToSec(cur[cur.length - 1][0]) >= 0.45) {
        markBreath(cur);
        cur = [];
        phrases.push(cur);
      }
    }
    cur.push(n);
    prevEnd = n[0] + n[1];
  });
  var MAXN = 24;
  for (var i = 0; i < phrases.length; i++) {
    var ph = phrases[i];
    if (ph.length <= MAXN) continue;
    var best = -1, bestScore = -Infinity;
    for (var k = 4; k < ph.length - 4; k++) {
      var sc = (ph[k][3].phraseEnd ? 10 : 0) + Math.min(ph[k][1], 2) - Math.abs(k - ph.length / 2) / ph.length * 4;
      if (ph[k + 1][3].melisma) continue;
      if (sc > bestScore) { bestScore = sc; best = k; }
    }
    if (best < 0) continue;
    var left = ph.slice(0, best + 1), right = ph.slice(best + 1);
    markBreath(left);
    phrases.splice(i, 1, left, right);
    i--;
  }
  return phrases;
}

export async function createVoice(o) {
  // o: { ctx, out (AudioNode), wasm, worklet, data (URL of the -vocal.json), secToBeat, beatToSec }
  var ctx = o.ctx;
  // the worklet and the engine once per audio context: a voice made again for words in another language reuses them
  if (!engines.has(ctx)) {
    engines.set(ctx, Promise.all([
      ctx.audioWorklet.addModule(o.worklet),
      fetch(o.wasm).then(function (res) { if (!res.ok) throw new Error('voice: ' + res.status); return res.arrayBuffer(); })
        .then(function (b) { return WebAssembly.compile(b); })
    ]).catch(function (e) { engines.delete(ctx); throw e; }));
  }
  var r = await Promise.all([
    engines.get(ctx),
    fetch(o.data).then(function (res) { if (!res.ok) throw new Error('words: ' + res.status); return res.json(); })
  ]);
  var mod = r[0][1], data = r[1];
  var english = data.lang === 'en';
  var x = (await WebAssembly.instantiate(mod, {})).exports;
  var enc = new TextEncoder(), dec = new TextDecoder();
  function call(fn, args) {
    var b = enc.encode(JSON.stringify(Object.assign({ fn: fn }, args)));
    var p = x.chimera_alloc(b.length);
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    var st = x.chimera_call(p, b.length);
    x.chimera_free(p, b.length);
    var v = JSON.parse(dec.decode(new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), x.chimera_result_len())));
    if (st) throw new Error('voice ' + fn + ': ' + v.error);
    return v;
  }
  var node = new AudioWorkletNode(ctx, 'am-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
  var gain = ctx.createGain();
  // the reader's voice volume v (0 to 1, the slider; 0.5 is VOICE_DB): (2v)^2 times, so +12 dB at the top, silent at 0
  function level(v) { return Math.pow(10, VOICE_DB / 20) * Math.pow(2 * Math.max(0, Math.min(1, v)), 2); }
  gain.gain.value = level(o.volume === undefined ? 0.5 : o.volume);
  var gate = ctx.createGain();  // fade both dry sound and room tail on stop
  var singer = connectSinger(ctx, node, gate), expression = singer.envelope;
  gate.connect(gain);
  gain.connect(o.out);

  // Two singers, each in a Worker of its own. The other register gets its own vocal tract and vibrato. It is
  // dropped until the next play when this device cannot sing both in time, and the lead goes on alone.
  function hire(part, body, octave, source) {
    var s = { part: part, body: body, octave: octave, worker: null, busy: false, id: 0, p: 0, k: 0, joins: -1 };
    s.ready = new Promise(function (resolve, reject) {
      var w = s.worker = new Worker(o.worklet);
      w.onmessage = function (e) {
        if (e.data.type === 'ready') { s.block = e.data.block; resolve(s); }
        else sung(s, e.data);
      };
      w.onerror = function (e) {
        if (window.console) console.warn('voice:', e.message);
        w.terminate(); s.worker = null;
        reject(new Error(e.message || 'its worker did not start'));
        if (run && s === second) useLeadOnly();
      };
      var first = notes.slice(0, 3).map(function (n) {
        return { midi: n[2] + octave, beats: 0.3, syl: Object.assign({}, n[3], { melisma: undefined }) };
      });
      var opening = null;
      try { if (first.length) opening = planLine(first, body).gestures; } catch (e) {}
      w.postMessage({ type: 'init', module: mod, rate: ctx.sampleRate, body: body, gestures: opening,
        source: Object.assign({ f0: 440 * Math.pow(2, ((notes.length ? notes[0][2] : 60) + octave - 69) / 12) }, source) });
    });
    return s;
  }
  var notes = data.notes || [], run = null, runs = 0;
  var section = { female: data.body.female ? 0 : 1, child: 0 };
  var lead = hire('lead', { female: data.body.female, child: data.body.child }, 0,
    { voiced: true, pressure: 8.1, tension: 0.51, brightness: 0.22, breathiness: 0.23, roughness: 0.07, drift: 10, vibratoRate: 5.9 });
  var second = hire('second', section, section.female ? 12 : -12,
    { pressure: 8.1, tension: 0.49, brightness: 0.22, breathiness: 0.26, roughness: 0.08, drift: 8, vibratoRate: 5.4 });
  function useLeadOnly() {
    run.solo = true;
    if (second.worker) second.worker.postMessage({ type: 'stop' });
    node.port.postMessage({ type: 'solo' });
  }
  // a block of a singer's samples: on to the audio thread, with its place in the music
  function sung(s, m) {
    if (!run || m.id !== s.id) return;       // of a phrase dropped since
    var late = ctx.currentTime - run.a0 - m.frame / ctx.sampleRate;
    // the first block is mostly the silence before the first consonants
    if (!run.solo && late > (m.first ? 0.2 : s === lead ? 0.05 : 0.015)) useLeadOnly();
    if (s === second && run.solo) return;
    if (late < m.pcm.length / ctx.sampleRate) {
      node.port.postMessage({ type: 'pcm', run: run.id, part: s.part, frame: m.frame, more: m.more,
        gain: s === lead ? 1 : 0.94, pcm: m.pcm }, [m.pcm.buffer]);
    }
    if (late > 1 && !m.last) {     // too slow even for one: leave this line, sing on from one still to come
      s.worker.postMessage({ type: 'stop' });
      s.id++; s.joins = -1;
    } else if (!m.last) return;
    s.busy = false;
    pump(s);
  }

  var phrases = phrasesOf(notes, o.beatToSec, english);

  // run: {id, a0: the AudioContext's time at music time t0, rate, sent, solo}
  var timer = 0;      // sends ahead once a second too: a background tab runs no animation frames
  function resetVoice() {
    if (expression.cancelAndHoldAtTime) expression.cancelAndHoldAtTime(ctx.currentTime);
    else expression.cancelScheduledValues(ctx.currentTime);
    expression.setTargetAtTime(STEADY, ctx.currentTime, 0.015);
    singer.stop();
    gate.gain.cancelScheduledValues(ctx.currentTime);
    gate.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
    [lead, second].forEach(function (s) {
      if (s.worker) s.worker.postMessage({ type: 'stop' });
      s.busy = false; s.id++; s.joins = -1;
    });
    node.port.postMessage({ type: 'stop' });
  }
  function planLine(line, body) {
    var plan = call('planSong', { notes: line, options: { body: body, bpm: 60, t0: PRE, vibrato: VIBRATO } });
    plan.gestures.forEach(function (g) {
      if (english && g.t1 - g.t0 > 0.12) openEnglishVowel(g);
      // Give voiced fricatives more airflow. Ease into vibrato only on holds.
      if (g.label === 'voiced frication' && g.targets.abduction) g.targets.abduction *= 1.45;
      if (g.targets.vibrato) g.targets.vibrato *= Math.max(0, Math.min(1, (g.t1 - g.t0 - 0.17) * 1.84));
    });
    return plan;
  }
  function audioAt(sec) { return run.a0 + (sec - run.t0) / run.rate; }
  function frameOf(at) { return Math.round((at - PRE - run.a0) * ctx.sampleRate); }
  // give a singer the next phrase, one at a time, until it is AHEAD of the music
  function pump(s) {
    while (run && s.worker && !s.busy && s.p < phrases.length && !(s === second && run.solo)) {
      var ph = phrases[s.p], k = s.k, at = audioAt(o.beatToSec(ph[k][0]));
      if (at > ctx.currentTime + AHEAD) return;
      s.p++; s.k = 0;
      if (at - PRE < ctx.currentTime - 0.5) { s.joins = -1; continue; }
      try { sing(s, ph, k, at); } catch (e) { if (window.console) console.warn(e); }
    }
  }
  // the phrase's notes from note k on, as the planner takes them
  function lineOf(ph, k) {
    var notesIn = [];
    for (var i = k; i < ph.length; i++) {
      var b = ph[i][0], d = ph[i][1];
      var syl = ph[i][3];
      if (i === k && syl.melisma) syl = Object.assign({}, syl, { melisma: undefined });
      var len = (o.beatToSec(b + d) - o.beatToSec(b)) / run.rate;
      if (ph[i][4]) len -= Math.min(0.15, 0.3 * len);      // the breath where a long run was cut
      // CHIMERA fits this onset into the previous note. On fast runs
      // reserve most of that note for its vowel, respecting explicit timing.
      if (notesIn.length && notesIn[notesIn.length - 1].beats < 0.22 && syl.onsetShare == null) {
        syl = Object.assign({}, syl, { onsetShare: 0.3 });
      }
      // A sustained vowel leaves room to articulate the following sibilant.
      if (english && notesIn.length && notesIn[notesIn.length - 1].beats >= 0.45 &&
          syl.onset && syl.onset.length === 1) {
        var c = syl.onset[0];
        if (c.dur == null && (c.ipa === 's' || c.ipa === 'ʃ')) {
          syl = Object.assign({}, syl, { onset: [Object.assign({}, c, { dur: 0.14 })] });
        }
      }
      if (len >= 0.35 && syl.coda && syl.coda.length) {
        syl = Object.assign({}, syl, { coda: syl.coda.map(function (c) {
          if (c.dur != null) return c;
          if (c.ipa === 'v' || c.ipa === 'z') return Object.assign({}, c, { dur: 0.105 });
          // Let a single English final consonant carry through the release.
          if (english && syl.wordEnd && syl.coda.length === 1) {
            if (c.ipa === 'ŋ') return Object.assign({}, c, { dur: 0.13 });
            if (c.ipa === 't' && c.aspirated == null) return Object.assign({}, c, { dur: 0.12, aspirated: true });
          }
          return c;
        }) });
      }
      notesIn.push({ midi: ph[i][2], beats: len, syl: syl });
    }
    return notesIn;
  }
  function sing(s, ph, k, at) {
    var line = lineOf(ph, k), sr = ctx.sampleRate;
    var plan = planLine(line.map(function (n) { return { midi: n.midi + s.octave, beats: n.beats, syl: n.syl }; }), s.body);
    var frame = frameOf(at), frames, cut = false;
    if (s === lead) {
      if (!run.sent++) {
        // Keep the previous release muted during the silent lead-in after
        // a seek. Open just before the first consonants, even at half speed.
        var breath = plan.gestures.find(function (g) { return g.targets.breath > 0; });
        var onset = breath ? Math.max(0, breath.t0 - breath.rampIn - 0.06) : 0;
        gate.gain.setTargetAtTime(1, Math.max(ctx.currentTime, at - PRE + onset), 0.012);
      }
      shapeVowels(expression, line, at, english);
      // the lead sings line into line: this one stops where the next begins, which goes on from it
      frames = Math.ceil((plan.end + 0.6) * sr);
      var next = s.p < phrases.length ? frameOf(audioAt(o.beatToSec(phrases[s.p][0][0]))) : Infinity;
      if (next < frame + frames) { cut = true; frames = next - frame; }
    } else {
      frame += Math.round(0.008 * sr);
      frames = Math.ceil((plan.end + 0.32) * sr);
    }
    s.worker.postMessage({ type: 'phrase', id: ++s.id, part: s.part, gestures: plan.gestures,
      frame: frame, frames: frames, cut: cut, joined: s.joins === frame });
    s.joins = cut ? next : -1;
    s.busy = true;
  }
  // both singers warm (or the lead alone, where the other cannot start)
  await Promise.all([lead.ready, second.ready.catch(function () {})]).catch(function (e) {
    [lead, second].forEach(function (s) { if (s.worker) s.worker.terminate(); });
    node.disconnect(); gain.disconnect();
    throw e;
  });
  return {
    data: data,
    /** sing from the music's time `sec` (MIDI seconds) at speed `rate`: the music is at `sec` now */
    play: function (sec, rate) {
      resetVoice();
      run = null;
      if (!notes.length) return;
      run = { id: ++runs, a0: ctx.currentTime, t0: sec, rate: rate || 1, sent: 0, solo: !second.worker };
      node.port.postMessage({ type: 'anchor', run: run.id });
      if (ctx.state !== 'running') ctx.resume();
      singer.start();
      // the first note far enough ahead to sing its consonants on time (a held syllable's later notes are skipped)
      var soon = ctx.currentTime + PRE + 0.08 + Math.min(0.6, lead.block), p = 0, k = 0;
      while (p < phrases.length) {
        var ph = phrases[p];
        while (k < ph.length && (audioAt(o.beatToSec(ph[k][0])) < soon || ph[k][3].melisma)) k++;
        if (k < ph.length) break;
        p++; k = 0;
      }
      lead.p = second.p = p; lead.k = second.k = k;
      this.tick();
      if (!timer) timer = setInterval(this.tick, 1000);
    },
    /** while playing (every frame): sing the phrases that come next */
    tick: function () { pump(lead); pump(second); },
    stop: function () {
      run = null;
      clearInterval(timer); timer = 0;
      resetVoice();
    },
    /** done with this voice (the words in another language were picked): silent and unplugged */
    close: function () {
      run = null;
      clearInterval(timer); timer = 0;
      resetVoice();
      [lead, second].forEach(function (s) { if (s.worker) s.worker.terminate(); s.worker = null; });
      node.disconnect(); gain.disconnect();
    },
    /** the voice volume, 0 to 1 (0.5: the default level) */
    setVolume: function (v) { gain.gain.setTargetAtTime(level(v), ctx.currentTime, 0.03); },
    get rate() { return run ? run.rate : 1; }
  };
}

/* ------------------------------------------------------------------ the Voice staff */

var MEI = 'http://www.music-encoding.org/ns/mei', XML = 'http://www.w3.org/XML/1998/namespace';

/** A multi-measure rest written out: one measure with a measure rest each (so another staff can have notes there). */
function expandMultiRests(doc) {
  Array.prototype.slice.call(doc.getElementsByTagNameNS(MEI, 'multiRest')).forEach(function (mr) {
    var m = mr.closest('measure'), num = +mr.getAttribute('num') || 1, n0 = +m.getAttribute('n') || 0;
    mr.parentNode.replaceChild(doc.createElementNS(MEI, 'mRest'), mr);
    var after = m;
    for (var k = 1; k < num; k++) {
      var copy = doc.createElementNS(MEI, 'measure');
      copy.setAttribute('n', String(n0 + k));
      Array.prototype.forEach.call(m.children, function (c) {
        if (c.localName === 'staff') copy.appendChild(c.cloneNode(true));
      });
      Array.prototype.forEach.call(copy.querySelectorAll('[*|id]'), function (e) { e.removeAttributeNS(XML, 'id'); });
      after.parentNode.insertBefore(copy, after.nextSibling);
      after = copy;
    }
  });
}
function measuresOf(doc) {
  var seen = {}, out = [];
  Array.prototype.forEach.call(doc.getElementsByTagNameNS(MEI, 'measure'), function (m) {
    var n = m.getAttribute('n') || '';
    seen[n] = (seen[n] || 0) + 1;
    out.push({ key: n + '#' + seen[n], el: m });
  });
  return out;
}
/** the key signature a scoreDef (or staffDef) right before measure `m` sets, or null */
function keyBefore(m) {
  for (var p = m.previousElementSibling; p && p.localName !== 'measure'; p = p.previousElementSibling) {
    if (p.localName === 'scoreDef' || p.localName === 'staffDef') {
      var k = p.getElementsByTagNameNS(MEI, 'keySig')[0];
      if (k) return k;
    }
  }
  return null;
}

/** the n of the staff drawn at the top (the first staffDef in score order) */
function firstStaffN(grp) {
  var d = grp.getElementsByTagNameNS(MEI, 'staffDef')[0];
  return d ? d.getAttribute('n') : null;
}

/** The page's MEI with the melody (and its words) on a Voice staff at the top (named Voice when `labelled`): measure by measure (multi-measure
 *  rests written out), its ties, slurs and fermatas, its key changes; the ids prefixed (v-) so they stay unique. */
export function withVoice(pageText, melodyText, labelled) {
  var P = new DOMParser();
  var page = P.parseFromString(pageText, 'application/xml'), mel = P.parseFromString(melodyText, 'application/xml');
  if (page.getElementsByTagName('parsererror').length || mel.getElementsByTagName('parsererror').length) return pageText;
  expandMultiRests(page);
  expandMultiRests(mel);
  var sd = page.getElementsByTagNameNS(MEI, 'scoreDef')[0], grp = sd && sd.getElementsByTagNameNS(MEI, 'staffGrp')[0];
  var melDef = mel.getElementsByTagNameNS(MEI, 'staffDef')[0];
  if (!grp || !melDef) return pageText;
  var ns = Array.prototype.map.call(page.getElementsByTagNameNS(MEI, 'staffDef'), function (d) { return +d.getAttribute('n') || 0; });
  var V = String(Math.max.apply(null, ns.concat([0])) + 1);
  var pageStaves = Array.prototype.map.call(sd.getElementsByTagNameNS(MEI, 'staffDef'), function (d) { return d.getAttribute('n'); });
  function own(e) { return page.importNode(e, true); }
  var count = 0;
  function prefix(e) {
    [e].concat(Array.prototype.slice.call(e.querySelectorAll('*'))).forEach(function (x) {
      var id = x.getAttributeNS(XML, 'id');
      if (id) x.setAttributeNS(XML, 'xml:id', 'v-' + id);
      else if (x.localName === 'note' || x.localName === 'chord' || x.localName === 'rest') x.setAttributeNS(XML, 'xml:id', 'v-' + (++count));
      ['startid', 'endid', 'plist'].forEach(function (a) {
        var v = x.getAttribute(a);
        if (v) x.setAttribute(a, v.replace(/#(\S+)/g, '#v-$1'));
      });
    });
    return e;
  }
  // the staff's definition: the melody's clef, key and meter; named on a full score
  var def = own(melDef);
  def.setAttribute('n', V);
  Array.prototype.slice.call(def.children).forEach(function (c) { if (c.localName === 'label' || c.localName === 'labelAbbr') def.removeChild(c); });
  if (labelled) {
    var lab = page.createElementNS(MEI, 'label'); lab.textContent = 'Voice';
    var ab = page.createElementNS(MEI, 'labelAbbr'); ab.textContent = 'V.';
    def.insertBefore(ab, def.firstChild); def.insertBefore(lab, ab);
  }
  var top = firstStaffN(grp);
  grp.insertBefore(def, grp.firstChild);

  var melBy = {};
  measuresOf(mel).forEach(function (m) { melBy[m.key] = m.el; });
  measuresOf(page).forEach(function (pm) {
    var mm = melBy[pm.key], staff;
    if (mm && mm.getElementsByTagNameNS(MEI, 'staff')[0]) {
      staff = prefix(own(mm.getElementsByTagNameNS(MEI, 'staff')[0]));
      Array.prototype.forEach.call(mm.children, function (c) {
        if (c.localName === 'tie' || c.localName === 'slur' || c.localName === 'fermata') {
          var ce = prefix(own(c));
          ce.setAttribute('staff', V);
          pm.el.appendChild(ce);
        }
      });
    } else {
      staff = page.createElementNS(MEI, 'staff');
      var layer = page.createElementNS(MEI, 'layer'); layer.setAttribute('n', '1');
      layer.appendChild(page.createElementNS(MEI, 'mRest'));
      staff.appendChild(layer);
    }
    staff.setAttribute('n', V);
    // the marks the score sets over its top staff (tempo, rehearsal letters) go over the Voice staff, now the top
    Array.prototype.forEach.call(pm.el.children, function (c) {
      if ((c.localName === 'tempo' || c.localName === 'reh') && c.getAttribute('staff') === top) c.setAttribute('staff', V);
    });
    var firstStaff = pm.el.getElementsByTagNameNS(MEI, 'staff')[0];
    pm.el.insertBefore(staff, firstStaff || pm.el.firstChild);
    // key changes: the page's own change for every staff becomes one per page staff, the Voice staff keeps the
    // melody's key (a transposing part's written key is not the voice's)
    var mk = mm ? keyBefore(mm) : null, pk = null, at = null;
    for (var p = pm.el.previousElementSibling; p && p.localName !== 'measure'; p = p.previousElementSibling) {
      if (p.localName === 'scoreDef') { at = p; pk = p.getElementsByTagNameNS(MEI, 'keySig')[0] || null; break; }
    }
    if (!mk && !pk) return;
    if (!at) { at = page.createElementNS(MEI, 'scoreDef'); pm.el.parentNode.insertBefore(at, pm.el); }
    var direct = null;
    Array.prototype.forEach.call(at.children, function (c) { if (c.localName === 'keySig') direct = c; });
    var g = at.getElementsByTagNameNS(MEI, 'staffGrp')[0];
    if (!g) { g = page.createElementNS(MEI, 'staffGrp'); at.appendChild(g); }
    if (direct) {
      at.removeChild(direct);
      pageStaves.forEach(function (n) {
        var d = page.createElementNS(MEI, 'staffDef'); d.setAttribute('n', n);
        d.appendChild(direct.cloneNode(true));
        g.appendChild(d);
      });
    }
    var vk = mk;
    if (vk) {
      var d = page.createElementNS(MEI, 'staffDef'); d.setAttribute('n', V);
      d.appendChild(own(vk));
      Array.prototype.forEach.call(d.querySelectorAll('[*|id]'), function (e) { e.removeAttributeNS(XML, 'id'); });
      g.appendChild(d);
    }
  });
  return new XMLSerializer().serializeToString(page);
}
