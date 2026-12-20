// Turns raw motion sensor readings into strums. No browser code in here, so it can
// be tested with made-up swings (see dev/tests.html).
//
// The idea: work out how fast the phone moves towards or away from the ground.
// Each change of direction starts a new stroke, and a stroke can sound only once.
// It fires as soon as the push of the swing has peaked, which is BEFORE the middle of
// the swing, so the sound lands about when the hand passes the imaginary strings.

const SENSITIVITY = [
  // speed (m/s) and push (m/s²) a swing needs before it counts
  { speed: 1.0, push: 13 },
  { speed: 0.75, push: 9.5 },
  { speed: 0.52, push: 6.5 },
  { speed: 0.36, push: 4.5 },
  { speed: 0.24, push: 3.2 },
];

const HARDEST_PUSH = 60; // m/s², as loud as it gets
const SPEED_MEMORY = 1200; // ms; forgetting old speed stops sensor errors from adding up.
// Much shorter, and braking at the end of a hard swing looks like a swing back.
// In fast playing the errors add up sooner but the swings are small, so there it forgets faster.
const FAST_MEMORY = 450;
const PUSH_MEMORY = 200; // ms; speed has to come from a push just now, not from old braking
const SAME_WAY_GAP = 160; // ms between two strums in the same direction
const OTHER_WAY_GAP = 70; // ms between a down strum and an up strum
const IN_TIME = 900; // ms; an up strum only counts this soon after another strum
const ALONE = 600; // ms; a strum with nothing this close before it stands alone
const BOUNCE_TIME = 350; // ms after a lone strum when moving back is just the hand bouncing

class StrumDetector {
  constructor(level = 3) {
    this.setSensitivity(level);
    this.reset();
  }

  setSensitivity(level) {
    this.need = SENSITIVITY[Math.min(5, Math.max(1, level)) - 1];
  }

  reset() {
    this.t = null;
    this.pace = null;
    this.gravity = null;
    this.speed = 0; // upwards is positive
    this.side = 0;
    this.push = 0;
    this.hardest = 0;
    this.top = 0;
    this.fired = false;
    this.quiet = 0;
    this.last = { t: -1e9, side: 0, top: 0, gap: 1e9, back: true };
    this.level = 0; // 1 = just enough for a strum; drives the meter in the settings
  }

  // t in ms. `a` = acceleration without gravity (or null), `g` = with gravity.
  // iPhones report both with the opposite sign to Android. Measuring one against
  // the other cancels that out, so there is no need to know which phone it is.
  // Returns null, or { dir: 'down' | 'up', strength: 0..1 }.
  add(t, a, g) {
    if (this.t === null || t - this.t > 250 || t < this.t) {
      this.reset();
      this.t = t;
      this.gravity = a ? null : { ...g };
      return null;
    }
    let ms = Math.max(1, t - this.t);
    this.t = t;
    // Sensors tick evenly but their time stamps wobble, so use the average pace
    // unless a reading really went missing.
    this.pace = this.pace === null ? ms : this.pace + 0.08 * (Math.min(ms, this.pace * 2) - this.pace);
    if (ms < this.pace * 1.8) ms = this.pace;

    let up;
    if (a) {
      up = { x: g.x - a.x, y: g.y - a.y, z: g.z - a.z };
    } else {
      // No gyroscope: take the slow part of the signal as gravity.
      if (!this.gravity) this.gravity = { ...g };
      const k = 1 - Math.exp(-ms / 700);
      up = this.gravity;
      for (const axis of ['x', 'y', 'z']) up[axis] += (g[axis] - up[axis]) * k;
      a = { x: g.x - up.x, y: g.y - up.y, z: g.z - up.z };
    }
    const size = Math.hypot(up.x, up.y, up.z);
    if (size < 1) return null;
    const lift = (a.x * up.x + a.y * up.y + a.z * up.z) / size;

    // A phone that is being held still has no speed, whatever the sums say.
    this.quiet = Math.hypot(a.x, a.y, a.z) < 0.9 ? this.quiet + ms : 0;
    const beat = Math.max(this.last.gap, t - this.last.t);
    const memory = Math.min(SPEED_MEMORY, Math.max(FAST_MEMORY, beat * 4));
    this.speed = this.quiet > 90 ? 0 : this.speed * Math.exp(-ms / memory) + (lift * ms) / 1000;

    const side = Math.sign(this.speed);
    if (side !== this.side) {
      this.side = side;
      this.push = 0;
      this.hardest = 0;
      this.top = 0;
      this.fired = false;
    }
    const along = lift * side;
    const fast = Math.abs(this.speed);
    // To strum the same way twice, the hand has to go back in between.
    if (side === -this.last.side && fast > this.need.speed * 0.4) this.last.back = true;
    this.push = Math.max(this.push * Math.exp(-ms / PUSH_MEMORY), along);
    this.hardest = Math.max(this.hardest, along);
    this.top = Math.max(this.top, fast);
    this.level = Math.min(fast / this.need.speed, this.push / this.need.push);

    if (this.fired) {
      this.last.top = this.top;
      return null;
    }
    if (!side) return null;

    // The hand bounces back a little after a hard stop. The harder the last strum,
    // the more it takes to count as a new one going the other way.
    const since = t - this.last.t;
    const bounce = 0.75 * this.last.top * Math.exp(-since / 200);
    const peaked = along < this.hardest * 0.9 || fast > this.need.speed * 2.2;
    const gap = side === this.last.side ? SAME_WAY_GAP : OTHER_WAY_GAP;
    if (fast < Math.max(this.need.speed, bounce) || this.push < this.need.push || !peaked || since < gap) return null;
    if (side === this.last.side && !this.last.back) return null;
    // Players start with a down strum. A lone upward move is the arm getting ready for one.
    if (side > 0 && since > IN_TIME) return null;
    // Right after a lone strum, a much weaker move the other way is the hand bouncing back.
    if (side !== this.last.side && this.last.gap > ALONE && since < BOUNCE_TIME && fast < this.last.top * 0.6) return null;

    this.fired = true;
    this.last = { t, side, top: fast, gap: since, back: false };
    const { push } = this.need;
    const strength = Math.log(this.hardest / push) / Math.log(HARDEST_PUSH / push);
    return { dir: side < 0 ? 'down' : 'up', strength: Math.min(1, Math.max(0, strength)) };
  }
}
