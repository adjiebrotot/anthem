/* Anthem Madness: the singing voice, away from the page. This file runs in two places.
   In a Worker (one per singer) CHIMERA (github.com/jamesondh/chimera-vocal-synth, MIT, a physical model of the
   airway: lungs, vocal folds, tract, lips, nose) renders the phrases vocal.js plans, ahead of the music.
   In the AudioWorklet the finished samples are only mixed. The orchestra's synth runs on that same thread, and
   CHIMERA there takes half of it or more: on a slower device the music dragged while the voice sang, then the
   browser played the lost time in a rush. So never render CHIMERA in the worklet.
   Places are in frames from the anchor. The page sends 'anchor' in the same task as it tells the orchestra's
   sequencer (spessasynth, another worklet) to play or jump, so both take the same render quantum as their start.
   Message order is the order things happen; `run` counts the anchors. */
'use strict';

var KEYS = ['jaw', 'tbX', 'tbY', 'ttX', 'ttY', 'ttCurl', 'root', 'lipAp', 'lipProt', 'lipWidth', 'labiodental', 'velum',
  'larynx', 'epilarynx', 'ventricular', 'lateral', 'dorsum', 'abduction', 'closure', 'breath', 'f0', 'vibrato'];
var SOURCE = ['f0', 'glide', 'pressure', 'breathiness', 'tension', 'fry', 'roughness', 'vibratoDepth', 'vibratoRate',
  'drift', 'voiced', 'brightness'];
var RECORD = 272, MAX = 4000, BLOCK = 0.25, FADE = 0.04, EASE = 128;

function utf8(s) {
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

class Singer {
  constructor(module, rate) {
    this.x = new WebAssembly.Instance(module, {}).exports;
    this.h = this.x.engine_new(rate);
  }
  source(values) {
    var v = new Float64Array(this.x.memory.buffer, this.x.engine_values(this.h), 32).fill(NaN);
    SOURCE.forEach(function (k, i) {
      if (typeof values[k] === 'number' || typeof values[k] === 'boolean') v[i] = Number(values[k]);
    });
    this.x.engine_set_source(this.h);
  }
  body(m) { this.x.engine_set_body(this.h, m.female, m.child); }
  schedule(gestures, lead, replace) {
    var count = this.write(gestures);
    this.x.engine_schedule(this.h, count, lead, replace ? 1 : 0);
  }
  stop() { this.x.engine_stop_speech(this.h); }
  render(len) {
    var p = this.x.engine_render(this.h, len);
    return new Float32Array(this.x.memory.buffer, p, len);
  }
  write(gs) {
    var x = this.x, n = Math.min(gs.length, MAX), at = x.engine_records(this.h);
    var dv = new DataView(x.memory.buffer, at, n * RECORD), bytes = new Uint8Array(x.memory.buffer, at, n * RECORD);
    for (var i = 0; i < n; i++) {
      var g = gs[i], o = i * RECORD;
      var head = [g.t0, g.t1, g.rampIn, g.rampOut, g.strength, g.speed, g.releaseHold, g.tag];
      for (var j = 0; j < 8; j++) dv.setFloat64(o + j * 8, typeof head[j] === 'number' ? head[j] : NaN, true);
      for (var k = 0; k < KEYS.length; k++) {
        var t = g.targets[KEYS[k]];
        dv.setFloat64(o + 64 + k * 8, typeof t === 'number' ? t : NaN, true);
      }
      if (typeof g.label !== 'string') bytes[o + 240] = 255;
      else {
        var b = utf8(g.label).slice(0, 24);
        bytes[o + 240] = b.length;
        bytes.set(b, o + 241);
      }
    }
    return n;
  }
}

if (typeof registerProcessor === 'undefined') {
  // a singer: one phrase at a time, in blocks sent as soon as they are ready
  var singer, rate, job = null, ticking = false, next = new MessageChannel();
  var render = function (frames) {
    var pcm = new Float32Array(frames);
    for (var j = 0; j < frames; j += 4096) pcm.set(singer.render(Math.min(4096, frames - j)), j);
    return pcm;
  };
  var tick = function () {      // through the message queue, so a jump is read between two blocks
    if (!ticking) { ticking = true; next.port2.postMessage(0); }
  };
  next.port1.onmessage = function () {
    ticking = false;
    if (!job) return;
    var m = job, at = m.done, pcm = render(Math.min(Math.round(BLOCK * rate), m.frames - at));
    m.done += pcm.length;
    var last = m.done >= m.frames;
    if (last) job = null; else tick();
    self.postMessage({ type: 'pcm', id: m.id, frame: m.frame + at, first: !at, last: last, more: !last || m.cut, pcm: pcm }, [pcm.buffer]);
  };
  self.onmessage = function (e) {
    var m = e.data;
    if (m.type === 'init') {
      rate = m.rate;
      var make = function () { singer = new Singer(m.module, rate); singer.body(m.body); singer.source(m.source); };
      // the browser compiles the engine as it first runs: sing the opening unheard, then time a block
      make();
      if (m.gestures) singer.schedule(m.gestures, 0, true);
      render(Math.round(BLOCK * 2 * rate));
      var t = performance.now();
      render(Math.round(BLOCK * rate));
      t = performance.now() - t;
      make();
      self.postMessage({ type: 'ready', block: t / 1000 });
    } else if (m.type === 'phrase') {
      // a phrase that starts while the last one rings out goes on from it, in the same breath
      if (!m.joined) singer.stop();
      singer.schedule(m.gestures, 0, !m.joined);
      m.done = 0;
      job = m;
      tick();
    } else if (m.type === 'stop') job = null;
  };
} else {
  class VoiceProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.run = 0;
      this.origin = -1;        // the frame the run began at: the first quantum after its anchor
      this.blocks = [];
      this.fading = [];        // what a stop or a jump cut short, going out
      var self = this;
      this.port.onmessage = function (e) { self.handle(e.data); };
    }
    handle(m) {
      if (m.type === 'pcm') { if (m.run === this.run) this.blocks.push(m); }
      else if (m.type === 'anchor') { this.fade(); this.run = m.run; this.origin = -1; }
      else if (m.type === 'stop') { this.fade(); this.run = 0; }
      else if (m.type === 'solo') this.fade('second');
    }
    fade(part) {
      var origin = this.origin, keep = [], out = [];
      this.blocks.forEach(function (b) { (part && b.part !== part ? keep : out).push(b); });
      this.blocks = keep;
      if (origin >= 0 && out.length) this.fading.push({ blocks: out, origin: origin, gain: 1 });
    }
    // add the blocks to the output from frame `at` of their run; the ones played to the end go
    mix(blocks, out, at) {
      var len = out.length, kept = 0;
      for (var i = 0; i < blocks.length; i++) {
        var b = blocks[i], from = b.frame - at, n = b.pcm.length;
        if (from + n <= 0) continue;
        blocks[kept++] = b;
        if (from >= len) continue;
        // samples that come late (a slow device) are joined where the music is: ease in, and out before a hole
        if (b.ease === undefined) b.ease = from < 0 ? -from : -1;
        var end = b.more && from + n <= len + EASE && !blocks.some(function (x) { return x.part === b.part && x.frame === b.frame + n; });
        for (var j = Math.max(0, from), stop = Math.min(len, from + n); j < stop; j++) {
          var k = j - from, g = b.gain;
          if (b.ease >= 0 && k - b.ease < EASE) g *= (k - b.ease) / EASE;
          if (end && n - k < EASE) g *= (n - k) / EASE;
          out[j] += b.pcm[k] * g;
        }
      }
      blocks.length = kept;
    }
    process(inputs, outputs) {
      var out = outputs[0][0];
      if (!out) return true;
      var len = out.length, at = currentFrame, step = 1 / (FADE * sampleRate);
      for (var i = 0; i < this.fading.length; i++) {
        var f = this.fading[i], tail = new Float32Array(len);
        this.mix(f.blocks, tail, at - f.origin);
        for (var j = 0; j < len; j++) { f.gain = Math.max(0, f.gain - step); out[j] += tail[j] * f.gain; }
      }
      if (this.fading.length) this.fading = this.fading.filter(function (x) { return x.gain > 0; });
      if (this.run) {
        if (this.origin < 0) this.origin = at;
        this.mix(this.blocks, out, at - this.origin);
      }
      return true;
    }
  }
  registerProcessor('am-voice', VoiceProcessor);
}
