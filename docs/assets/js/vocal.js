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
export const VIBRATO = 32; // maximum depth in cents, reserved for longer vowels
var STEADY = 1.16;      // compensate for the cut in the vowel band

/* ------------------------------------------------------------------ the singer */

export const LEAD_SOURCE = { voiced: true, pressure: 8.1, tension: 0.49, brightness: 0.27,
  breathiness: 0.52, roughness: 0.11, drift: 14, vibratoRate: 5.55 };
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

  // Keep both mouths in focus. Their different vibrato rates already produce
  // a chorus. The room below provides width without delayed copies of every S.
  var presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2600;
  presence.Q.value = 0.9;
  presence.gain.value = 1.5;
  var air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 4500;
  air.gain.value = 4;
  expression.connect(presence).connect(air).connect(gain);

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
  wet.gain.value = 0.69;
  var shade = ctx.createBiquadFilter();
  shade.frequency.value = 4200;
  expression.connect(shade).connect(room).connect(wet).connect(gain);
  return expression.gain;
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
function openVowel(g) {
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
    t.jaw += 0.06;
    t.tbY -= 0.09;
    t.tbX -= 0.06;
  }
}

// CHIMERA blends simultaneous gestures by weight. Add short targets inside
// the existing breath and pitch gestures so written note times never move.
export function perform(plan, lang, female) {
  var extra = [];
  plan.gestures.forEach(function (g) {
    var d = g.t1 - g.t0, t = g.targets;
    if (d > 0.12 && (lang === 'en' || (lang === 'ja' && g.label === 'o'))) openVowel(g);
    if (g.label === 'voiced frication' && t.abduction) t.abduction *= 1.45;
    if (t.vibrato) {
      // The engine mixes against a resting weight of .05. Its usual weight
      // of 4 reaches full depth almost immediately, even with a long ramp.
      g.strength = 0.1;
      t.vibrato *= 1.5 * Math.max(0, Math.min(1, (d - 0.11) / 0.52));
      g.rampIn = 0.16;
    }
    // A held vowel opens with the swell. The tract move is confined to
    // the vowel itself, including when a diphthong closes before a coda.
    if (d > 0.28 && t.larynx != null && t.lipAp != null && t.jaw != null) {
      var peak = g.t0 + d * 0.4, open = Math.min(1, d / 0.7);
      extra.push({ label: 'swell', t0: peak, t1: peak + d * 0.08, rampIn: d * 0.4, rampOut: d * 0.52,
        strength: 1, targets: { jaw: t.jaw + 0.32 * open, lipAp: t.lipAp + 0.28 * open,
          larynx: t.larynx - 0.45 * open, breath: 1 + 0.13 * open } });
    }
    if (g.label === 'breath' && d > 0.35) {
      // Less pressure on entry and release changes the glottal tone as
      // well as the level. Keep air flowing through the final consonant.
      var rise = Math.min(0.24, d * 0.28), fall = Math.min(0.38, d * 0.32);
      extra.push({ label: 'entry', t0: g.t0, t1: g.t0, rampIn: g.rampIn, rampOut: rise,
        strength: 1, targets: { breath: 0.64, abduction: 0.13 } });
      extra.push({ label: 'release', t0: g.t1, t1: g.t1, rampIn: fall, rampOut: g.rampOut,
        strength: 1, targets: { breath: 0.62, abduction: 0.15 } });
    }
    if (g.label === 'pitch' && d >= 0.24) {
      // Ease into the pitch, then let it settle. Separate the two registers
      // a little in time and depth while keeping consonants together.
      var cents = (female ? -73 : -86) * Math.min(1, d / 0.6);
      extra.push({ label: 'approach', t0: g.t0, t1: g.t0 + 0.018, rampIn: g.rampIn,
        rampOut: Math.min(d * 0.38, female ? 0.15 : 0.18), strength: g.strength,
        targets: { f0: t.f0 * Math.pow(2, cents / 1200) } });
    }
  });
  // The worker has room for 4,000 records. Never crowd out the planner's own moves.
  if (plan.gestures.length + extra.length <= 4000) plan.gestures.push.apply(plan.gestures, extra);
}

// Negative lung pressure through open vocal folds gives a quiet intake of air.
// Fit it inside the unused lead-in, clear of both the last note and the first consonant.
function inhale(plan, room) {
  var breath = plan.gestures.find(function (g) { return g.label === 'breath'; });
  if (!breath || plan.end < PRE + 1.5 || plan.gestures.length >= 4000) return;
  var end = breath.t0 - breath.rampIn - 0.04, start = Math.max(0.01, PRE - room + 0.08);
  var span = end - start;
  if (span < 0.16) return;
  plan.gestures.unshift({ label: 'inhale', t0: start + span * 0.4, t1: start + span * 0.52,
    rampIn: span * 0.4, rampOut: span * 0.48, strength: 2,
    targets: { breath: -0.32, abduction: 0.54, jaw: 1.1, lipAp: 1.65, tbY: 6.4, tbX: 2.5 } });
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
    } else if (!n[3].melisma && cur[cur.length - 1][3].phraseEnd) {
      // A long line can run straight into the next one with no written rest.
      // Leave space after its final consonant, keeping the next attack on time.
      var end = beatToSec(prevEnd);
      // Short calls (e.g. repeated Mandarin exclamations) belong in one breath.
      var isEnglish = cur[0][3].lang ? cur[0][3].lang === 'en' : english;
      if (end - beatToSec(cur[0][0]) >= (isEnglish ? 3 : 3.5) && end - beatToSec(cur[cur.length - 1][0]) >= 0.45) {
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
  var expression = connectSinger(ctx, node, gate);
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
  var lead = hire('lead', { female: data.body.female, child: data.body.child }, 0, LEAD_SOURCE);
  var second = hire('second', section, section.female ? 12 : -12,
    { pressure: 7.8, tension: 0.47, brightness: 0.24, breathiness: 0.36, roughness: 0.12, drift: 11, vibratoRate: 5.05 });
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
        gain: s === lead ? 1.62 : 0.62, pcm: m.pcm }, [m.pcm.buffer]);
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
    perform(plan, line[0].syl.lang || data.lang, body.female);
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
      var syl = ph[i][3], lang = syl.lang || data.lang;
      if (i === k && syl.melisma) syl = Object.assign({}, syl, { melisma: undefined });
      var len = (o.beatToSec(b + d) - o.beatToSec(b)) / run.rate;
      if (ph[i][4]) len -= Math.min(0.15, 0.3 * len);      // the breath where a long run was cut
      // CHIMERA fits this onset into the previous note. On fast runs
      // reserve most of that note for its vowel, respecting explicit timing.
      if (notesIn.length && notesIn[notesIn.length - 1].beats < 0.22 && syl.onsetShare == null) {
        syl = Object.assign({}, syl, { onsetShare: 0.3 });
      }
      // The Japanese tap is a single brief contact. Keep it and /n/
      // distinct on long, connected lines, and avoid an English puff on /t/.
      if (lang === 'ja' && syl.onset && syl.onset.length) {
        syl = Object.assign({}, syl, { onset: syl.onset.map(function (c) {
          if (c.ipa === 'ɾ' && c.dur == null) return Object.assign({}, c, { dur: 0.035 });
          if (c.ipa === 'n' && c.dur == null) return Object.assign({}, c, { dur: 0.085 });
          if (c.ipa === 't' && c.aspirated == null) return Object.assign({}, c, { aspirated: false });
          return c;
        }) });
      }
      // A sustained vowel leaves room to articulate the following sibilant.
      if (lang === 'en' && notesIn.length && notesIn[notesIn.length - 1].beats >= 0.45 &&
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
          if (lang === 'en' && syl.wordEnd && syl.coda.length === 1) {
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
      if (!k) inhale(plan, at - (run.release || run.a0));
      run.release = at + line.reduce(function (sum, n) { return sum + n.beats; }, 0);
      if (!run.sent++) {
        // Keep the previous release muted during the silent lead-in after
        // a seek. Open just before the first consonants, even at half speed.
        var breath = plan.gestures.find(function (g) { return g.targets.breath; });
        var onset = breath ? Math.max(0, breath.t0 - breath.rampIn - 0.06) : 0;
        gate.gain.setTargetAtTime(1, Math.max(ctx.currentTime, at - PRE + onset), 0.012);
      }
      shapeVowels(expression, line, at, (line[0].syl.lang || data.lang) === 'en');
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
