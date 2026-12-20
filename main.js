const $ = (id) => document.getElementById(id);

// Each set stays in one key, so any order of its chords sounds good.
const SETS = {
  rock: { label: 'Rock', chords: ['E', 'G', 'A', 'D'], sound: 'rock', gels: ['#ff2b16', '#ff9a1f'] },
  campfire: { label: 'Campfire', chords: ['G', 'C', 'D', 'Em', 'Am', 'Bm'], sound: 'acoustic', gels: ['#f0560c', '#ffc23d'] },
  sad: { label: 'Sad', chords: ['Am', 'F', 'C', 'G', 'Dm', 'Em'], sound: 'clean', gels: ['#2f52ff', '#7fc4ff'] },
  blues: { label: 'Blues', chords: ['E7', 'A7', 'B7', 'D7'], sound: 'clean', gels: ['#8a2bff', '#ff5fa8'] },
};
const SOUNDS = { acoustic: 'Acoustic', clean: 'Clean', rock: 'Distorted' };

// sound null = whatever suits the set. neck = playing on the fretboard, shape = what is pressed there.
const settings = { set: 'rock', sound: null, level: 3, vibe: true, neck: false, shape: 'x02210' };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('air-guitar')));
} catch { /* private mode: just use the defaults */ }
if (!SETS[settings.set]) settings.set = 'rock';
if (!SOUNDS[settings.sound]) settings.sound = null;
if (!/^[x0-5]{6}$/.test(settings.shape)) settings.shape = 'x02210';
settings.neck = settings.neck === true;
const save = () => {
  try { localStorage.setItem('air-guitar', JSON.stringify(settings)); } catch { /* same */ }
};

const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const touch = matchMedia('(pointer: coarse)').matches;
const app = $('app');
const deck = $('deck');
const neck = $('neck');
const stringsEl = $('strings');
const currentSet = () => SETS[settings.set];
const currentSound = () => settings.sound || currentSet().sound;

let playing = false;
let panelOpen = false;

// --- Which chord is held ------------------------------------------------------------

const LATE = 130; // ms: letting go just before the swing still counts
const fingers = new Map(); // pointer or key -> pad number, newest last
let latched = null; // kept on without a finger (mouse click)
let letGo = { pad: null, at: -1e9 };

function heldPad() {
  if (fingers.size) return [...fingers.values()].pop();
  return latched;
}

// A chord name, a fretboard shape like 'x02210', or null for a muted "chk".
function heldChord(now = performance.now()) {
  if (settings.neck) return settings.shape === 'xxxxxx' ? null : settings.shape;
  let pad = heldPad();
  if (pad === null && now - letGo.at < LATE) pad = letGo.pad;
  if (pad === null && panelOpen) pad = 0; // so test swings in the settings sound nice
  return pad === null ? null : currentSet().chords[pad];
}

function press(id, pad) {
  if (pad === null || pad >= currentSet().chords.length) return;
  latched = null;
  fingers.delete(id);
  fingers.set(id, pad);
  showHeld();
}

function release(id) {
  if (!fingers.has(id)) return;
  letGo = { pad: fingers.get(id), at: performance.now() };
  fingers.delete(id);
  showHeld();
}

function releaseAll() {
  fingers.clear();
  latched = null;
  letGo = { pad: null, at: -1e9 };
  showHeld();
}

function showHeld() {
  if (settings.neck) return showNeck();
  const held = heldPad();
  [...deck.children].forEach((el, i) => {
    el.classList.toggle('held', i === held);
    el.setAttribute('aria-pressed', i === held);
  });
  Stage.chord = held === null ? null : currentSet().chords[held];
  showHint();
}

// --- The fretboard --------------------------------------------------------------------------

const STRING_NAMES = ['Low E', 'A', 'D', 'G', 'B', 'High E'];

function buildNeck() {
  let html = '';
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 5; f++) {
      html += `<button class="spot${f ? '' : ' open'}" data-s="${s}" data-f="${f}" style="--t:${(3.8 - s * 0.5).toFixed(1)}px">${f ? '' : '<span></span>'}</button>`;
    }
  }
  html += '<button id="lift">Lift all</button>';
  for (let f = 1; f <= 5; f++) html += `<span class="fret${f === 3 || f === 5 ? ' mark' : ''}" aria-hidden="true">${f}</span>`;
  neck.innerHTML = html;
}

function showNeck() {
  const frets = settings.shape;
  neck.querySelectorAll('.spot').forEach((el) => {
    const s = Number(el.dataset.s);
    const f = Number(el.dataset.f);
    const at = frets[s];
    el.classList.toggle('muted', at === 'x');
    if (f) {
      el.classList.toggle('on', at === String(f));
      el.setAttribute('aria-pressed', at === String(f));
      el.setAttribute('aria-label', `${STRING_NAMES[s]} string, fret ${f}`);
    } else {
      el.firstChild.textContent = at === 'x' ? '✕' : at === '0' ? 'O' : '';
      el.setAttribute('aria-label', `${STRING_NAMES[s]} string: ${at === 'x' ? 'muted' : 'played'}`);
    }
  });
  Stage.chord = chordName(frets);
  neck.setAttribute('aria-label', 'Fretboard, ' + (Stage.chord || 'all strings muted'));
  showHint();
}

function setShape(shape) {
  settings.shape = shape;
  showNeck();
  save();
}

// Tap a fret to press it, tap it again to lift the finger. Tap the nut end to mute a string.
function tapSpot(el) {
  const s = Number(el.dataset.s);
  const f = el.dataset.f;
  const frets = [...settings.shape];
  if (f === '0') frets[s] = frets[s] === 'x' ? '0' : 'x';
  else frets[s] = frets[s] === f ? '0' : f;
  setShape(frets.join(''));
}

neck.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.spot');
  if (!el || e.button) return;
  e.preventDefault(); // no focus ring, no double handling as a click
  tapSpot(el);
});
neck.addEventListener('click', (e) => {
  if (e.target.id === 'lift') return setShape('000000');
  // Enter on a focused spot, or a screen reader.
  const el = e.target.closest('.spot');
  if (el && e.detail === 0) tapSpot(el);
});

function setMode(onNeck) {
  settings.neck = onNeck;
  neck.hidden = !onNeck;
  deck.hidden = onNeck;
  releaseAll();
  // The fretboard plays notes no chord button uses; get them ready in the background.
  if (onNeck) preparePlucks([], undefined, NECK_NOTES);
  showSettings();
  layout();
  save();
}

// --- Strumming ----------------------------------------------------------------------

let strums = 0;

function buzz(ms) {
  if (settings.vibe && navigator.vibrate) navigator.vibrate(ms);
}

function strum(dir, strength) {
  // Sound first, everything else after.
  if (!Sound.ready) return soundLost();
  const chord = heldChord();
  const played = Sound.guitar.strum(chord, dir, strength);
  buzz(chord ? 14 + Math.round(16 * strength) : 8);
  played.forEach(({ string, after }) => Stage.pluck(string, strength * (chord ? 1 : 0.15), after));
  Stage.flare(chord ? strength : strength * 0.2);
  if (chord) strums++;
  showHint();
}

// --- Motion ----------------------------------------------------------------------------

const detector = new StrumDetector(settings.level);
let motion = 'off'; // off, waiting, on, denied, none, insecure
let motionTimer = 0;
let meter = 0;

function onMotion(e) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x === null) return; // computers send one empty reading
  if (motion !== 'on') setMotion('on');
  if (!playing || document.hidden) return;
  const a = e.acceleration;
  const hit = detector.add(e.timeStamp, a && a.x !== null ? a : null, g);
  if (hit) strum(hit.dir, hit.strength);
  if (panelOpen) meter = Math.max(meter, detector.level);
}

// The first call has to come straight from a tap, or iPhones refuse to ask.
async function startMotion() {
  const Motion = window.DeviceMotionEvent;
  if (!window.isSecureContext) return setMotion('insecure');
  if (!Motion) return setMotion('none');
  if (Motion.requestPermission) {
    let answer = 'denied';
    try {
      answer = await Motion.requestPermission();
    } catch { /* treated as no */ }
    Sound.unlock(); // the question can interrupt the sound
    if (answer !== 'granted') return setMotion('denied');
  }
  setMotion('waiting');
  detector.reset();
  window.addEventListener('devicemotion', onMotion);
  clearTimeout(motionTimer);
  motionTimer = setTimeout(() => motion === 'waiting' && setMotion('none'), 1500);
}

const MOTION_TEXT = {
  off: 'Not started yet.',
  waiting: 'Looking for the motion sensor…',
  on: 'Working. Swing down or up to strum.',
  denied: 'Not allowed, so swinging does nothing. Close this page completely, open it again and choose Allow. You can always swipe across the strings instead.',
  none: touch
    ? 'No signal from the motion sensor. In your browser, check that this site may use motion sensors. You can always swipe across the strings instead.'
    : 'This device has no motion sensor. Drag across the strings instead.',
  insecure: 'Browsers allow motion only on secure (https) pages. Swipe across the strings instead.',
};

function setMotion(state) {
  motion = state;
  $('motion').textContent = MOTION_TEXT[state];
  $('motionAgain').hidden = state === 'on' || state === 'waiting' || (state === 'none' && !touch);
  if (state === 'denied') notice('motion', 'Motion is off. Swipe the strings instead.', 'Try again', startMotion);
  else if (state === 'none' && touch) notice('motion', 'No motion sensor. Swipe the strings instead.', 'Try again', startMotion);
  else if (state === 'insecure' && touch) notice('motion', 'Swinging needs an https page. Swipe the strings instead.');
  else clearNotice('motion');
  showHint();
}

// --- Messages ---------------------------------------------------------------------------

let noticeKind = null;

function notice(kind, text, action, run) {
  noticeKind = kind;
  const box = $('notice');
  box.querySelector('p').textContent = text;
  const button = box.querySelector('.do');
  button.hidden = !action;
  button.textContent = action || '';
  button.onclick = () => {
    clearNotice(kind);
    run();
  };
  box.hidden = false;
}

function clearNotice(kind = noticeKind) {
  if (kind !== noticeKind) return;
  noticeKind = null;
  $('notice').hidden = true;
}

function soundLost() {
  Sound.wake().then(() => {
    if (Sound.ready) clearNotice('sound');
  });
  if (noticeKind !== 'sound') notice('sound', 'The phone paused the sound.', 'Turn it back on', () => Sound.wake());
}

// A short guide for the first few strums, then it gets out of the way.
function showHint() {
  const swing = motion === 'on' || motion === 'waiting';
  let text = '';
  if (playing && strums < 3 && settings.neck) {
    text = swing ? 'Press the frets, then swing' : touch ? 'Press the frets, then swipe the strings' : 'Click the frets, then drag across the strings';
  } else if (playing && strums < 3) {
    if (heldPad() !== null) text = swing ? 'Now swing the phone down' : touch ? 'Now swipe the strings' : 'Now drag across the strings, or press Space';
    else text = touch ? 'Hold a chord with your thumb' : 'Click a chord, or hold a key 1–' + currentSet().chords.length;
  }
  if ($('hint').textContent !== text) $('hint').textContent = text;
}

// --- Layout -------------------------------------------------------------------------------

let turn = 0; // degrees the app is turned against the screen

function layout() {
  const vw = innerWidth;
  const vh = innerHeight;
  // A phone that flips to landscape in mid-swing: keep the app fixed to the phone.
  turn = 0;
  if (touch && vw > vh && vh < 520) {
    const angle = screen.orientation ? screen.orientation.angle : window.orientation;
    turn = angle === 270 || angle === -90 ? 90 : -90;
  }
  app.classList.toggle('turned', turn !== 0);
  app.classList.toggle('left', turn === -90);
  app.classList.toggle('right', turn === 90);
  const w = turn ? vh : vw;
  const h = turn ? vw : vh;
  app.style.cssText = turn ? `width:${w}px;height:${h}px;transform:translate(-50%,-50%) rotate(${turn}deg)` : '';
  app.style.setProperty('--h', h + 'px');
  app.classList.toggle('broad', w > h);

  const top = stringsEl.offsetTop;
  const tall = stringsEl.offsetHeight;
  const first = top + tall * 0.1 + 4;
  const last = top + tall * 0.72;
  Stage.floor = playing ? (settings.neck ? neck : deck).offsetTop : h;
  Stage.strings = playing ? [0, 1, 2, 3, 4, 5].map((i) => first + ((last - first) * i) / 5) : [];
  Stage.resize(w, h);
}

// Screen position -> position inside the app, also when it is turned.
function spot(e) {
  const dx = e.clientX - innerWidth / 2;
  const dy = e.clientY - innerHeight / 2;
  if (turn === -90) return { x: -dy + innerHeight / 2, y: dx + innerWidth / 2 };
  if (turn === 90) return { x: dy + innerHeight / 2, y: -dx + innerWidth / 2 };
  return { x: e.clientX, y: e.clientY };
}

// The pad nearest to the finger, so there are no dead gaps between them.
function padAt(e) {
  const { x, y } = spot(e);
  let best = null;
  let distance = Infinity;
  [...deck.children].forEach((el, i) => {
    const px = x - el.offsetLeft - deck.offsetLeft;
    const py = y - el.offsetTop - deck.offsetTop;
    const dx = Math.max(0, -px, px - el.offsetWidth);
    const dy = Math.max(0, -py, py - el.offsetHeight);
    if (dx + dy < distance) [best, distance] = [i, dx + dy];
  });
  return best;
}

// --- Fingers, mouse and keys ----------------------------------------------------------------

deck.addEventListener('pointerdown', (e) => {
  const pad = padAt(e);
  if (e.pointerType === 'mouse') {
    // One mouse cannot hold and strum at once, so a click keeps the chord on.
    latched = latched === pad ? null : pad;
    showHeld();
    return;
  }
  deck.setPointerCapture(e.pointerId);
  press(e.pointerId, pad);
});
deck.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  const pad = padAt(e);
  if (pad !== fingers.get(e.pointerId)) press(e.pointerId, pad);
});
deck.addEventListener('pointerup', (e) => release(e.pointerId));
deck.addEventListener('pointercancel', (e) => {
  // The phone took the touch away (for example the screen turned) but the thumb is
  // most likely still there. Keep the chord until the next touch.
  const pad = fingers.get(e.pointerId);
  release(e.pointerId);
  if (pad !== undefined && !fingers.size && !document.hidden) {
    latched = pad;
    showHeld();
  }
});
deck.addEventListener('click', (e) => {
  if (e.detail !== 0) return; // only Enter on a focused chord or a screen reader
  const pad = [...deck.children].indexOf(e.target.closest('.pad'));
  latched = latched === pad ? null : pad;
  showHeld();
});

const swipes = new Map();
stringsEl.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  stringsEl.setPointerCapture(e.pointerId);
  swipes.set(e.pointerId, { y: spot(e).y, t: e.timeStamp, start: spot(e).y, crossed: 0 });
});
stringsEl.addEventListener('pointermove', (e) => {
  const swipe = swipes.get(e.pointerId);
  if (!swipe) return;
  const { y } = spot(e);
  const ms = Math.max(1, e.timeStamp - swipe.t);
  const down = y > swipe.y;
  const [low, high] = down ? [swipe.y, y] : [y, swipe.y];
  let hit = [0, 1, 2, 3, 4, 5].filter((i) => Stage.strings[i] > low && Stage.strings[i] <= high);
  if (!down) hit = hit.reverse();
  if (hit.length) {
    const strength = Math.min(1, Math.max(0.12, Math.abs(y - swipe.y) / ms / 2.2));
    const gap = Math.min(0.014, ms / 1000 / hit.length);
    hit.forEach((i, k) => pickString(i, strength, down, k * gap));
    if (!swipe.crossed) {
      buzz(10);
      if (heldChord()) strums++;
      showHint();
    }
    swipe.crossed += hit.length;
  }
  swipe.y = y;
  swipe.t = e.timeStamp;
});
stringsEl.addEventListener('pointerup', (e) => {
  const swipe = swipes.get(e.pointerId);
  swipes.delete(e.pointerId);
  if (!swipe || swipe.crossed || Math.abs(spot(e).y - swipe.start) > 10) return;
  const near = Stage.strings.findIndex((y) => Math.abs(y - swipe.start) < 18);
  if (near >= 0) pickString(near, 0.5, true);
});
stringsEl.addEventListener('pointercancel', (e) => swipes.delete(e.pointerId));

function pickString(i, strength, down, after = 0) {
  if (!Sound.ready) return soundLost();
  const chord = heldChord();
  Sound.guitar.pick(i, chord, strength, down, after);
  const sounds = chord && chordNotes(chord)[i] !== null;
  Stage.pluck(i, strength * (sounds ? 1 : 0.15), after);
  if (sounds) Stage.flare(strength * 0.3);
}

addEventListener('keydown', (e) => {
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (panelOpen) {
    if (e.key === 'Escape') closePanel();
    return;
  }
  if (/^[1-6]$/.test(e.key)) {
    if (!e.repeat) press('key' + e.key, e.key - 1);
    return;
  }
  const dir = { ' ': 'down', ArrowDown: 'down', ArrowUp: 'up' }[e.key];
  if (!dir || (e.key === ' ' && e.target.closest('header, #notice'))) return;
  e.preventDefault();
  if (!e.repeat) strum(dir, 0.7);
});
addEventListener('keyup', (e) => {
  release('key' + e.key);
  if (e.key === ' ' && playing && !panelOpen && e.target.closest('#deck')) e.preventDefault();
});

// Phones pause sound after calls and alarms; the next touch brings it back.
for (const type of ['pointerup', 'touchend', 'keydown']) {
  addEventListener(type, () => {
    if (playing && !Sound.ready) Sound.wake().then(() => Sound.ready && clearNotice('sound'));
  }, true);
}
for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) {
  addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

// --- Keeping the screen on ------------------------------------------------------------------

let wakeLock = null;

async function keepAwake() {
  if (!navigator.wakeLock || document.hidden || (wakeLock && !wakeLock.released)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
  } catch { /* battery saver can refuse; touching the chords keeps the screen on too */ }
}

document.addEventListener('visibilitychange', () => {
  if (!playing) return;
  if (document.hidden) {
    releaseAll();
    swipes.clear();
    Sound.sleep();
    return;
  }
  detector.reset();
  keepAwake();
  Sound.wake();
  setTimeout(() => !document.hidden && !Sound.ready && soundLost(), 600);
});
addEventListener('blur', releaseAll);

// --- Buttons and settings --------------------------------------------------------------------

function buttons(row, entries, choose) {
  row.innerHTML = '';
  for (const [value, label] of entries) {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.value = value;
    b.onclick = () => choose(value);
    row.append(b);
  }
}
const mark = (row, value) => [...row.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.value === String(value)));

function showSettings() {
  mark($('modes'), settings.neck ? 'neck' : 'chords');
  $('modehelp').textContent = settings.neck
    ? 'Tap a spot on the frets to press it, and tap it again to lift your finger. Tap O at the left end to mute a string. Then swing.'
    : 'Hold a chord button with your thumb, then swing.';
  mark($('sets'), settings.set);
  mark($('sounds'), currentSound());
  mark($('levels'), settings.level);
  $('vibe').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', Boolean(b.dataset.on) === settings.vibe));
  if (Sound.guitar) Sound.guitar.sound = currentSound();
}

function openSet(name) {
  settings.set = name;
  const { chords, gels } = currentSet();
  document.documentElement.style.setProperty('--gel', gels[0]);
  document.documentElement.style.setProperty('--gel2', gels[1]);
  Stage.setGels(gels);
  deck.innerHTML = chords.map((c) => `<button class="pad" aria-label="${c}" aria-pressed="false">${letterSvg(c)}</button>`).join('');
  releaseAll();
  showSettings();
  save();
}

buttons($('modes'), [['chords', 'Chord buttons'], ['neck', 'Fretboard']], (mode) => setMode(mode === 'neck'));
buttons($('sets'), Object.entries(SETS).map(([id, s]) => [id, s.label]), openSet);
buttons($('sounds'), Object.entries(SOUNDS), (sound) => {
  settings.sound = sound;
  showSettings();
  save();
});
buttons($('levels'), [1, 2, 3, 4, 5].map((n) => [n, n]), (level) => {
  settings.level = level;
  detector.setSensitivity(level);
  showSettings();
  save();
});
$('vibe').hidden = !navigator.vibrate || !touch;
$('vibe').querySelectorAll('button').forEach((b) => {
  b.onclick = () => {
    settings.vibe = Boolean(b.dataset.on);
    buzz(25);
    showSettings();
    save();
  };
});

function drawMeter() {
  if (!panelOpen) return;
  meter *= 0.93;
  $('meter').firstElementChild.style.transform = `scaleX(${Math.min(1, meter / 2)})`;
  requestAnimationFrame(drawMeter);
}
$('gear').onclick = () => {
  releaseAll();
  panelOpen = true;
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  meter = 0;
  drawMeter();
};
function closePanel() {
  panelOpen = false;
  $('panel').hidden = true;
  $('gear').focus({ focusVisible: false });
}
$('done').onclick = closePanel;
$('motionAgain').onclick = startMotion;
$('notice').querySelector('.close').onclick = () => clearNotice();

$('soundhelp').textContent = iphone
  ? 'Turn the volume up with the side buttons. On older iPhones, also flip the silent switch on the left side so no orange shows. Check that the sound is not going to a Bluetooth speaker.'
  : 'Turn up the media volume, and check that the sound is not going to a Bluetooth speaker. Bluetooth also adds a delay: the phone’s own speaker or a cable is much faster.';

const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
let installPrompt = null;
function showInstall() {
  const box = $('install');
  box.hidden = installed || !(installPrompt || iphone);
  box.querySelector('button').hidden = !installPrompt;
  box.querySelector('p').textContent = installPrompt
    ? 'It opens like an app and works without internet.'
    : 'In Safari, tap Share, then Add to Home Screen. It opens like an app and works without internet.';
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  showInstall();
});
addEventListener('appinstalled', () => {
  installPrompt = null;
  $('install').hidden = true;
});
$('install').querySelector('button').onclick = () => installPrompt && installPrompt.prompt();

// --- Curtain up --------------------------------------------------------------------------------

// Android can hold the screen upright, but only in full screen.
async function holdUpright() {
  if (!touch || iphone) return;
  try {
    if (!installed && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('portrait');
  } catch { /* not allowed here: layout() turns the app back instead */ }
}

$('intro').onclick = () => {
  if (playing) return;
  // Ask about motion first: iPhones only allow the question straight from the tap.
  const asked = startMotion();
  const ready = Sound.unlock();
  holdUpright();
  keepAwake();
  playing = true;
  app.classList.remove('closed');
  $('intro').hidden = true;
  showSettings();
  layout();
  showHint();
  // Opening chord: shows at once whether the sound works. It waits for the motion question
  // (on iPhones it pauses the sound) and for the sound to really run, because phones take a
  // moment to start their speaker and would swallow a chord played straight away.
  Promise.all([ready, asked]).then(soundRunning).then((ok) => {
    if (ok) openingChord();
    else notice('sound', 'Tap to turn the sound on.', 'Sound on', () => Sound.wake().then(soundRunning).then((on) => (on ? openingChord() : soundLost())));
  });
};

function openingChord() {
  Sound.guitar.strum(settings.neck ? heldChord() : currentSet().chords[0], 'down', 0.7).forEach(({ string, after }) => Stage.pluck(string, 0.8, after));
  Stage.flare(1);
  Stage.heat = 0.8;
}

// True once the sound clock is really moving; false if it is still stuck after a while.
function soundRunning() {
  if (Sound.ctx && Sound.ctx.state !== 'running') Sound.unlock();
  return new Promise((done) => {
    const start = Sound.ctx ? Sound.ctx.currentTime : 0;
    const until = performance.now() + 1500;
    const check = () => {
      if (Sound.ready && Sound.ctx.currentTime > start + 0.08) return done(true);
      if (performance.now() > until) return done(false);
      setTimeout(check, 25);
    };
    check();
  });
}

$('intro').querySelector('.sign').innerHTML = letterSvg('AIR') + letterSvg('GUITAR');
Stage.init($('stage'));
buildNeck();
neck.hidden = !settings.neck;
deck.hidden = settings.neck;
openSet(settings.set);
setMotion('off');
showInstall();
layout();
addEventListener('resize', layout);
if (screen.orientation) screen.orientation.addEventListener?.('change', layout);
addEventListener('orientationchange', () => setTimeout(layout, 60));
preparePlucks(currentSet().chords, undefined, settings.neck ? NECK_NOTES : []);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
