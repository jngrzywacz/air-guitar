// The picture: lamps and beams, the giant chord, six strings that shake, and the crowd.
// Kept light on purpose, because slow drawing would also delay the sound of a swing.

const Stage = {
  // Filled in by main.js: size of the app and where the strings are.
  w: 0, h: 0, strings: [], floor: 0,
  gels: ['#ff2b16', '#ff9a1f'],
  chord: null,
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  heat: 0, // how hard you have been playing lately; lights and crowd follow it
  hit: 0, // the latest strum, fades quickly
  shakes: [0, 1, 2, 3, 4, 5].map(() => ({ from: -1e9, size: 0 })),
  letters: new Map(),

  init(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.cone = this.makeCone();
    let frame = 0;
    let before = 0;
    const loop = (now) => {
      requestAnimationFrame(loop);
      // Half speed when nothing much is moving, to save battery.
      if (this.heat < 0.02 && this.hit < 0.02 && ++frame % 2) return;
      this.draw(now, Math.min(60, now - before));
      before = now;
    };
    requestAnimationFrame(loop);
  },

  resize(w, h) {
    this.w = w;
    this.h = h;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.3e6 / (w * h)));
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.scale = scale;
    this.crowd = [this.makeCrowd(1, 0.8), this.makeCrowd(2, 1.15)];
  },

  setGels(gels) {
    this.gels = gels;
    this.cones = gels.map((c) => this.tint(this.cone, c));
  },

  pluck(string, strength, after = 0) {
    this.shakes[string] = { from: performance.now() + after * 1000, size: 0.3 + 0.7 * strength };
  },

  flare(strength) {
    this.heat = Math.min(1, this.heat + 0.05 + 0.11 * strength);
    this.hit = Math.max(this.hit, 0.35 + 0.65 * strength);
  },

  // --- Sprites, drawn once -------------------------------------------------------

  makeCone() {
    const [w, h] = [128, 256];
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d');
    const image = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const half = 3 + (w / 2 - 4) * (y / h);
      const along = Math.pow(1 - y / h, 1.15);
      for (let x = 0; x < w; x++) {
        const off = Math.abs(x - w / 2 + 0.5) / half;
        const across = off < 1 ? Math.pow(1 - off * off, 1.6) : 0;
        const i = (y * w + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
        image.data[i + 3] = 255 * across * along;
      }
    }
    g.putImageData(image, 0, 0);
    return c;
  },

  tint(sprite, color) {
    const c = Object.assign(document.createElement('canvas'), { width: sprite.width, height: sprite.height });
    const g = c.getContext('2d');
    g.drawImage(sprite, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  },

  makeCrowd(seed, size) {
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed % 10000) / 10000;
    };
    for (let i = 0; i < 5; i++) random();
    const height = 90 * size;
    const c = Object.assign(document.createElement('canvas'), {
      width: Math.ceil((this.w + 60) * this.scale),
      height: Math.ceil(height * this.scale),
    });
    const g = c.getContext('2d');
    g.scale(this.scale, this.scale);
    g.fillStyle = g.strokeStyle = size > 1 ? '#050304' : '#120a0b';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let x = -10; x < this.w + 70; x += (22 + random() * 12) * size) {
      const r = (6.5 + random() * 2) * size;
      const y = height - (27 + random() * 12) * size;
      g.beginPath();
      g.ellipse(x, y, r * 0.86, r, 0, 0, 7);
      g.fill();
      g.beginPath();
      g.ellipse(x, y + r * 3.1, r * 1.9, r * 2.1, 0, 0, 7);
      g.fill();
      if (random() < 0.42) {
        // An arm in the air, some of them throwing the horns.
        const way = random() < 0.5 ? -1 : 1;
        const hx = x + way * r * (1.7 + random());
        const hy = y - r * (1.9 + random() * 1.4);
        g.lineWidth = r * 0.62;
        g.beginPath();
        g.moveTo(x + way * r * 1.4, y + r * 1.9);
        g.lineTo(x + way * r * 2.3, y + r * 0.2);
        g.lineTo(hx, hy);
        g.stroke();
        g.beginPath();
        g.arc(hx, hy, r * 0.48, 0, 7);
        g.fill();
        if (random() < 0.6) {
          g.lineWidth = r * 0.24;
          g.beginPath();
          g.moveTo(hx - r * 0.36, hy);
          g.lineTo(hx - r * 0.48, hy - r * 1.15);
          g.moveTo(hx + r * 0.36, hy);
          g.lineTo(hx + r * 0.48, hy - r * 1.05);
          g.stroke();
        }
      }
    }
    return { image: c, height };
  },

  // --- Every frame -----------------------------------------------------------------

  draw(now, ms) {
    const { g, w, h } = this;
    if (!w || !this.cones) return;
    this.heat *= Math.exp(-ms / 2600);
    this.hit *= Math.exp(-ms / 260);
    // Strums only nudge the light. Full flashes at strumming speed could hurt people
    // who are sensitive to flicker.
    const light = 0.5 + 0.45 * this.heat + (this.calm ? 0.04 : 0.16) * this.hit;
    const floor = this.floor || h;
    const sway = this.calm ? 0 : now / 1000;

    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#050304';
    g.fillRect(0, 0, w, h);

    // Haze glowing behind the crowd.
    const haze = g.createRadialGradient(w / 2, floor, 0, w / 2, floor, Math.max(w * 0.6, floor * 0.5));
    haze.addColorStop(0, this.gels[0]);
    haze.addColorStop(1, '#050304');
    g.globalAlpha = light * 0.75;
    g.fillStyle = haze;
    g.fillRect(0, 0, w, floor);

    g.globalCompositeOperation = 'lighter';
    const lamps = w > 700 ? 8 : 5;
    const long = floor * 1.25;
    for (let i = 0; i < lamps; i++) {
      const x = (w * (i + 0.5)) / lamps;
      const aim = (0.5 - (i + 0.5) / lamps) * 0.95;
      const turn = aim + Math.sin(sway * 0.5 + i * 1.9) * (0.1 + 0.16 * this.heat);
      const wide = long * 0.3;
      g.save();
      g.translate(x, -14);
      g.rotate(turn);
      g.globalAlpha = Math.min(1, light * (i % 2 ? 0.85 : 1));
      g.drawImage(this.cones[i % 2], -wide / 2, 0, wide, long);
      g.globalAlpha = light * 0.28;
      g.drawImage(this.cone, -wide / 6, 0, wide / 3, long * 0.42);
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';

    if (this.strings.length) {
      this.drawChord();
      this.drawCrowd(now, floor);
      this.strings.forEach((y, i) => this.drawString(i, y, now));
    } else {
      this.drawCrowd(now, floor);
    }
    g.globalAlpha = 1;
  },

  drawChord() {
    if (!this.chord) return;
    const { g, w } = this;
    if (!this.letters.has(this.chord)) {
      const { width, parts } = letter(this.chord);
      this.letters.set(this.chord, { width, parts: parts.map((p) => ({ ...p, path: new Path2D(p.d) })) });
    }
    const { width, parts } = this.letters.get(this.chord);
    const top = this.strings[0];
    const tall = this.strings[5] - top;
    const size = Math.min((tall * 1.16) / 100, (w * 0.8) / width) * (1 + (this.calm ? 0 : 0.05) * this.hit);
    g.save();
    g.translate(w / 2 - (width * size) / 2, top + tall / 2 - 50 * size);
    g.scale(size, size);
    g.globalAlpha = 0.86 + 0.14 * this.hit;
    g.fillStyle = '#fff1d6';
    for (const p of parts) {
      g.save();
      g.translate(p.x, 0);
      g.scale(p.scale, p.scale);
      g.fill(p.path, 'evenodd');
      g.restore();
    }
    g.restore();
  },

  drawString(i, y, now) {
    const { g, w } = this;
    const { from, size } = this.shakes[i];
    const age = now - from;
    const fade = age < 0 ? 0 : size * Math.exp(-age / (520 - i * 45));
    const room = (this.strings[1] - this.strings[0]) * 0.42;
    const swing = fade * room;
    const thick = 4.6 - i * 0.55;
    if (swing > 0.4) {
      // A real string moves too fast to see: the eye gets a blurred lens shape.
      g.globalAlpha = 0.4;
      g.fillStyle = this.gels[1];
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(w / 2, y - swing * 2, w, y);
      g.quadraticCurveTo(w / 2, y + swing * 2, 0, y);
      g.fill();
    }
    const now2 = swing * Math.cos(age * (0.11 + i * 0.012));
    const ripple = swing * 0.35 * Math.cos(age * 0.27);
    const line = () => {
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + (now2 + ripple) * 1.33, w * 0.7, y + (now2 - ripple) * 1.33, w, y);
      g.stroke();
    };
    g.globalAlpha = 1;
    // Dark edge first, so strings stay visible in front of the letter.
    g.strokeStyle = '#050304';
    g.lineWidth = thick + 5;
    line();
    g.strokeStyle = fade > 0.04 ? '#fff8ea' : '#c9b79c';
    g.lineWidth = thick;
    line();
  },

  drawCrowd(now, floor) {
    const { g } = this;
    this.crowd.forEach(({ image, height }, i) => {
      const jump = this.calm ? 0 : (4 + 16 * this.heat) * this.heat * Math.abs(Math.sin(now / 190 + i * 1.3)) + this.hit * 5;
      const drift = this.calm ? 0 : Math.sin(now / 900 + i * 2) * 5;
      g.globalAlpha = 1;
      g.drawImage(image, -30 + drift, floor - height + 22 - i * 4 - jump, image.width / this.scale, height);
    });
    g.fillStyle = '#050304';
    g.fillRect(0, floor, this.w, this.h - floor);
  },
};
