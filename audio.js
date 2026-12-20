// The guitar. Every string is a small physical model (a delay line that feeds back into
// itself), worked out once per note and kept in memory, so a strum starts instantly.

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const OPEN_STRINGS = [40, 45, 50, 55, 59, 64]; // E A D G B E, thickest first

// Finger positions, thickest string first. x = not played.
const CHORDS = {
  A: 'x02220', Am: 'x02210', A7: 'x02020',
  B7: 'x21202', Bm: 'x24432',
  C: 'x32010',
  D: 'xx0232', Dm: 'xx0231', D7: 'xx0212',
  E: '022100', Em: '022000', E7: '020100',
  F: '133211',
  G: '320003',
};
const ROOTS = { A: 45, B: 47, C: 48, D: 50, E: 40, F: 41, G: 43 };

// Notes for the six strings; null = not played. `name` is a chord name, or a shape from the
// fretboard such as 'x02210'. Distortion turns full chords into mud, so for named chords the
// middle note becomes a fifth, which is what rock players do (power chords). A shape you
// pressed yourself is played as it is.
function chordNotes(name, power = false) {
  const named = name in CHORDS;
  return [...(named ? CHORDS[name] : name)].map((fret, i) => {
    if (fret === 'x') return null;
    const note = OPEN_STRINGS[i] + Number(fret);
    const step = (note - ROOTS[name[0]] + 24) % 12;
    return named && power && (step === 3 || step === 4) ? note + 7 - step : note;
  });
}

// The name of whatever shape is pressed on the fretboard, like 'Am', 'G7' or 'D/F#'.
// '?' when it is no chord we know, null when every string is muted.
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const KINDS = [
  ['', [0, 4, 7]], ['m', [0, 3, 7]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]], ['maj7', [0, 4, 7, 11]],
  ['5', [0, 7]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]],
  ['add9', [0, 2, 4, 7]], ['dim', [0, 3, 6]], ['7', [0, 4, 10]],
];
function chordName(shape) {
  const notes = chordNotes(shape).filter((n) => n !== null);
  if (!notes.length) return null;
  const bass = notes[0] % 12;
  const have = new Set(notes.map((n) => n % 12));
  const fits = (root, steps) => steps.length === have.size && steps.every((s) => have.has((root + s) % 12));
  // The lowest note is usually the root; otherwise it is a chord over another bass note.
  for (const [kind, steps] of KINDS) if (fits(bass, steps)) return NOTE_NAMES[bass] + kind;
  for (const [kind, steps] of KINDS) {
    for (let root = 0; root < 12; root++) if (fits(root, steps)) return NOTE_NAMES[root] + kind + '/' + NOTE_NAMES[bass];
  }
  return '?';
}

const STRING_KINDS = {
  acoustic: { seconds: 3, bright: 0.72, ring: 3.2, pick: 0.17, noise: 0.75, edge: 0.75 },
  electric: { seconds: 4, bright: 0.82, ring: 5.5, pick: 0.11, noise: 0.35, edge: 0.6 },
  muted: { seconds: 0.16, bright: 0.6, ring: 0.09, pick: 0.2, noise: 1, edge: 0.9 },
};

const RATE = 44100;

function renderPluck(midi, { seconds, bright, ring, pick, noise, edge }) {
  const period = RATE / hz(midi);
  const w = (2 * Math.PI) / period;
  const a = 1 - bright;
  // Both filters in the loop delay the sound a little; take that off the length so the
  // string is in tune, and let an allpass filter cover the fraction of a sample.
  const need = period - Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
  const size = Math.floor(need - 0.3);
  const c = (1 - (need - size)) / (1 + (need - size));
  const loss = Math.pow(10, (-3 * period) / (ring * RATE));

  // The pick: a sharp snap plus some scratch, taken off at one point along the string.
  const raw = new Float32Array(size);
  let soft = 0;
  for (let i = 0; i < size; i++) {
    const snap = i === 0 ? 0.8 * Math.sqrt(size) : 0;
    soft += edge * (snap + noise * (Math.random() * 2 - 1) - soft);
    raw[i] = soft;
  }
  const line = new Float32Array(size);
  const apart = Math.max(1, Math.round(pick * size));
  let mean = 0;
  for (let i = 0; i < size; i++) {
    line[i] = raw[i] - raw[(i - apart + size) % size];
    mean += line[i] / size;
  }
  for (let i = 0; i < size; i++) line[i] -= mean;

  const out = new Float32Array(Math.ceil(seconds * RATE));
  const fade = out.length * 0.2;
  let low = 0;
  let inBefore = 0;
  let outBefore = 0;
  for (let s = 0, p = 0; s < out.length; s++) {
    const x = line[p];
    out[s] = x * Math.min(1, (out.length - s) / fade);
    low += bright * (x - low);
    const y = c * low + inBefore - c * outBefore;
    inBefore = low;
    outBefore = y;
    line[p] = y * loss;
    if (++p === size) p = 0;
  }

  // Same loudness for every note.
  const part = Math.min(out.length, RATE * 0.1);
  let power = 0;
  let peak = 0;
  for (let i = 0; i < part; i++) {
    power += (out[i] * out[i]) / part;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const scale = Math.min(0.2 / Math.sqrt(power), 1 / peak);
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return out;
}

const plucks = new Map();
function pluckBuffer(kind, midi) {
  const key = kind + midi;
  if (!plucks.has(key)) {
    const data = renderPluck(midi, STRING_KINDS[kind]);
    const buffer = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: RATE });
    buffer.copyToChannel(data, 0);
    plucks.set(key, buffer);
  }
  return plucks.get(key);
}

// Every note the fretboard can play: open strings up to the fifth fret.
const NECK_NOTES = OPEN_STRINGS.flatMap((open) => [0, 1, 2, 3, 4, 5].map((fret) => open + fret));

// Prepares every note in small steps, so the page stays responsive. `firstNotes` and the
// notes of `firstChords` go first. Notes already made are skipped.
function preparePlucks(firstChords, done = () => {}, firstNotes = []) {
  const jobs = new Map();
  const want = (kind, midi) => !plucks.has(kind + midi) && jobs.set(kind + midi, [kind, midi]);
  firstNotes.forEach((n) => (want('electric', n), want('acoustic', n)));
  for (const name of [...firstChords, ...Object.keys(CHORDS)]) {
    chordNotes(name).forEach((n) => n && (want('electric', n), want('acoustic', n)));
    chordNotes(name, true).forEach((n) => n && want('electric', n));
  }
  OPEN_STRINGS.forEach((n) => want('muted', n));
  const list = [...jobs.values()];
  const step = () => {
    const until = performance.now() + 10;
    while (list.length && performance.now() < until) pluckBuffer(...list.shift());
    if (list.length) setTimeout(step, 4);
    else done();
  };
  step();
}

// --- Amps and room -------------------------------------------------------------

function buildRig(ctx) {
  const chain = (...nodes) => nodes.reduce((from, to) => (from.connect(to), to));
  const level = (value) => new GainNode(ctx, { gain: value });
  const filter = (type, frequency, Q = 0.7, gain = 0) => new BiquadFilterNode(ctx, { type, frequency, Q, gain });
  const shaper = (amount, oversample) => {
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * amount);
    return new WaveShaperNode(ctx, { curve, oversample });
  };

  // Soft limiter. A normal compressor node would add several milliseconds of delay.
  const master = level(0.5);
  chain(master, shaper(2.2, 'none'), level(0.95), ctx.destination);

  // A big hall: fading noise.
  const hall = new AudioBuffer({ length: Math.ceil(1.4 * RATE), numberOfChannels: 2, sampleRate: ctx.sampleRate });
  for (let ch = 0; ch < 2; ch++) {
    const data = hall.getChannelData(ch);
    let soft = 0;
    for (let i = 0; i < data.length; i++) {
      soft += 0.35 * (Math.random() * 2 - 1 - soft);
      data[i] = soft * Math.pow(1 - i / data.length, 3);
    }
  }
  const room = level(1);
  chain(room, new ConvolverNode(ctx, { buffer: hall }), master);

  const out = (node, wet) => {
    node.connect(master);
    chain(node, level(wet), room);
  };

  const acoustic = level(1.35);
  out(chain(acoustic, filter('highpass', 75), filter('peaking', 210, 1, 4), filter('peaking', 2900, 0.8, 4), filter('highshelf', 7000, 0.7, -3)), 0.16);

  const clean = level(1.05);
  const cleanOut = chain(clean, filter('highpass', 90), filter('peaking', 2400, 0.8, 4), filter('lowpass', 6500));
  out(cleanOut, 0.22);
  const wobble = new DelayNode(ctx, { delayTime: 0.014, maxDelayTime: 0.05 });
  const lfo = new OscillatorNode(ctx, { frequency: 0.8 });
  chain(lfo, level(0.0035), wobble.delayTime);
  lfo.start();
  chain(cleanOut, wobble, level(0.45), master);

  const rock = level(0.5);
  const rockVolume = level(0.3);
  const rockBody = filter('highpass', 95);
  out(chain(
    rock, filter('highpass', 110), shaper(16, '2x'),
    rockBody, filter('peaking', 1300, 0.8, 4), filter('lowpass', 4600), filter('lowpass', 5200),
    rockVolume
  ), 0.14);

  return { acoustic, clean, rock, rockVolume, rockBody };
}

class Guitar {
  constructor(ctx) {
    this.ctx = ctx;
    this.rig = buildRig(ctx);
    this.ringing = [];
    this.sound = 'acoustic';
  }

  // Plays a whole strum right now. No chord = muted "chk".
  // Returns which strings sounded and when (seconds from now), for the picture.
  strum(chord, dir, strength) {
    const down = dir === 'down';
    const notes = chord ? chordNotes(chord, this.sound === 'rock') : OPEN_STRINGS.map(() => null);
    let order = [0, 1, 2, 3, 4, 5].filter((i) => !chord || notes[i] !== null);
    // Up strums run the other way and only catch the thinner strings.
    if (!down) order = order.reverse().slice(0, 4);
    const gap = chord ? 0.015 - 0.009 * strength : 0.003;
    const tone = this.touch(strength, down);
    const t = this.ctx.currentTime;
    if (chord) notes.forEach((n, i) => n === null && this.damp(i, t));
    return order.map((string, k) => {
      this.pluck(string, notes[string], t + k * gap, (down ? 1 : 0.92) * (1 - 0.05 * k), tone);
      return { string, after: k * gap };
    });
  }

  // One string, for swiping across the screen.
  pick(string, chord, strength, down, after = 0) {
    const note = chord ? chordNotes(chord, this.sound === 'rock')[string] : null;
    this.pluck(string, note, this.ctx.currentTime + after, 1, this.touch(strength, down));
  }

  // Harder = louder and sharper. Up strums are thinner and brighter.
  touch(strength, down) {
    const { ctx, rig } = this;
    const loud = 0.16 + 0.84 * Math.pow(strength, 1.2);
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1500 + 9500 * strength + (down ? 0 : 2500), Q: 0.5 });
    const body = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 380, gain: down ? 1.5 : -15 });
    const volume = new GainNode(ctx, { gain: loud });
    tone.connect(body).connect(volume).connect(rig[this.sound]);
    // Distortion squashes loud and soft together and adds its own low notes, so set the
    // loudness and thinness after it as well.
    if (this.sound === 'rock') {
      rig.rockVolume.gain.setTargetAtTime(0.07 + 0.2 * strength, ctx.currentTime, 0.003);
      rig.rockBody.frequency.setTargetAtTime(down ? 95 : 240, ctx.currentTime, 0.003);
    }
    return tone;
  }

  pluck(string, note, t, gain, output) {
    this.damp(string, t);
    const muted = note === null;
    const kind = muted ? 'muted' : this.sound === 'acoustic' ? 'acoustic' : 'electric';
    const source = new AudioBufferSourceNode(this.ctx, { buffer: pluckBuffer(kind, muted ? OPEN_STRINGS[string] : note) });
    const volume = new GainNode(this.ctx, { gain: gain * (muted ? (this.sound === 'rock' ? 0.45 : 1.3) : 1) });
    source.connect(volume).connect(output);
    source.start(t);
    this.ringing[string] = { source, volume };
  }

  damp(string, t) {
    const old = this.ringing[string];
    if (!old) return;
    old.volume.gain.setTargetAtTime(0, t, 0.008);
    old.source.stop(t + 0.07);
    this.ringing[string] = null;
  }
}

// --- Getting phones to make sound --------------------------------------------------

const Sound = {
  ctx: null,
  guitar: null,

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  },

  // Must run inside a tap or key press the first time.
  unlock() {
    if (!this.ctx) {
      const iphoneSession = navigator.audioSession;
      // On iPhones this makes the sound play even with the silent switch on.
      if (iphoneSession) iphoneSession.type = 'playback';
      else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) this.playSilence();
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.guitar = new Guitar(this.ctx);
    }
    if (this.ready) return Promise.resolve();
    return this.ctx.resume().catch(() => {});
  },

  // Older iPhones: a looping silent clip, made here, does the same job.
  playSilence() {
    const bytes = new Uint8Array(44 + 8000).fill(128);
    const view = new DataView(bytes.buffer);
    const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    text(0, 'RIFF'); view.setUint32(4, 36 + 8000, true); text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true); view.setUint32(28, 8000, true);
    view.setUint16(32, 1, true); view.setUint16(34, 8, true);
    text(36, 'data'); view.setUint32(40, 8000, true);
    const clip = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
    clip.loop = true;
    clip.play().catch(() => {});
    this.silence = clip;
  },

  sleep() {
    if (this.ctx) this.ctx.suspend().catch(() => {});
    if (this.silence) this.silence.pause();
  },

  wake() {
    if (this.silence) this.silence.play().catch(() => {});
    return this.unlock();
  },
};
