/* Anthem Madness: the singing voice's AudioWorklet. CHIMERA (github.com/jamesondh/chimera-vocal-synth, MIT, a
   physical model of the airway: lungs, vocal folds, tract, lips, nose) renders here, in its own wasm instance; the
   page (vocal.js) plans each phrase on the main thread and sends its gestures with the music's time (MIDI seconds) its
   plan time 0 falls on. The music's clock is anchored here, on the audio thread, when an 'anchor' arrives: the page
   sends it in the same task as it tells the orchestra's sequencer (spessasynth, another worklet) to play or jump, so
   both take the same render quantum as the music's position `sec`. Between phrases and while paused the engine
   sleeps (silence, no rendering). Message order is the order things happen. */
'use strict';

var KEYS = ['jaw', 'tbX', 'tbY', 'ttX', 'ttY', 'ttCurl', 'root', 'lipAp', 'lipProt', 'lipWidth', 'labiodental', 'velum',
  'larynx', 'epilarynx', 'ventricular', 'lateral', 'dorsum', 'abduction', 'closure', 'breath', 'f0', 'vibrato'];
var SOURCE = ['f0', 'glide', 'pressure', 'breathiness', 'tension', 'fry', 'roughness', 'vibratoDepth', 'vibratoRate',
  'drift', 'voiced', 'brightness'];
var RECORD = 272, MAX = 4000, FADE = 0.04;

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

// The real-time lead and the background singer use the same WASM interface.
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

// Run the second section in a dedicated Worker. Send half-second blocks as soon
// as they are ready so even a long opening line can start on time.
if (typeof registerProcessor === 'undefined') {
  var singer, rate;
  self.onmessage = function (e) {
    var m = e.data;
    if (m.type === 'init') {
      rate = m.rate;
      singer = new Singer(m.module, rate);
      singer.body(m.body);
      singer.source(m.source);
      return;
    }
    singer.schedule(m.gestures, 0, true);
    var total = Math.ceil((m.end + 0.32) * rate), block = Math.round(rate / 2);
    for (var i = 0; i < total; i += block) {
      var pcm = new Float32Array(Math.min(block, total - i));
      for (var j = 0; j < pcm.length; j += 4096) {
        pcm.set(singer.render(Math.min(4096, pcm.length - j)), j);
      }
      self.postMessage({ at: m.at + i / rate, first: i === 0, pcm: pcm }, [pcm.buffer]);
    }
  };
} else {
  class VoiceProcessor extends AudioWorkletProcessor {
    constructor(options) {
      super();
      this.engine = new Singer(options.processorOptions.module, sampleRate);
      this.awake = false;
      this.until = 0;          // the AudioContext time the last scheduled sound has faded by
      this.gain = 1;
      this.fading = false;
      this.failed = false;
      this.queue = [];         // phrases that came while the voice was fading out (a jump): sung once it is quiet
      this.a0 = 0; this.t0 = 0; this.rate = 1;     // the music's time t0 was at AudioContext time a0, going at rate
      var self = this;
      this.port.onmessage = function (e) {
        if (self.failed) return;
        try { self.handle(e.data); } catch (err) { self.fail(err); }
      };
      this.port.postMessage({ type: 'ready' });
    }
    fail(err) {
      this.failed = true;
      this.port.postMessage({ type: 'error', message: String(err) });
    }
    handle(m) {
      if (m.type === 'body') this.engine.body(m);
      else if (m.type === 'source') {
        this.engine.source(m.values);
      } else if (m.type === 'anchor') {
        this.a0 = currentTime; this.t0 = m.sec; this.rate = m.rate || 1;
      } else if (m.type === 'phrase') {
        if (this.fading) { this.queue.push(m); return; }
        // the plan's time 0 is the music's time m.t; the engine's clock is "now" at this render quantum
        if (!this.awake) { this.engine.stop(); this.gain = 1; }
        this.awake = true;
        var at = this.a0 + (m.t - this.t0) / this.rate;
        this.engine.schedule(m.gestures, Math.max(0, at - currentTime), m.replace);
        this.until = Math.max(this.until, at + m.end + 0.6);
      } else if (m.type === 'stop') {
        this.queue = [];
        if (this.awake) this.fading = true;   // fade out, then cancel what is left and sleep
      }
    }
    process(inputs, outputs) {
      var out = outputs[0];
      if (!out || !out.length) return true;
      var ch = out[0], len = ch.length;
      if (!this.awake || this.failed) { for (var c = 0; c < out.length; c++) out[c].fill(0); return true; }
      try {
        ch.set(this.engine.render(len));
      } catch (err) { ch.fill(0); this.fail(err); return true; }
      if (this.fading) {
        var step = 1 / (FADE * sampleRate);
        for (var i = 0; i < len; i++) { this.gain = Math.max(0, this.gain - step); ch[i] *= this.gain; }
        if (this.gain <= 0) {
          this.engine.stop(); this.fading = false; this.awake = false; this.until = 0;
          var q = this.queue; this.queue = [];
          for (var k = 0; k < q.length; k++) this.handle(q[k]);
        }
      }
      for (var c2 = 1; c2 < out.length; c2++) out[c2].set(ch);
      if (this.awake && !this.fading && currentTime > this.until) this.awake = false;   // all sung: sleep
      return true;
    }
  }
  registerProcessor('am-voice', VoiceProcessor);
}
