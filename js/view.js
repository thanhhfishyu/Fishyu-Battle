/* Camera (zoom/kéo) + vẽ trận đấu lên canvas. */
(function () {
  'use strict';

  class Camera {
    constructor() {
      this.x = 0; this.y = 0; this.s = 1; this.fit = 1;
      this.vw = 1; this.vh = 1; this.aw = 1; this.ah = 1;
      this.cx = 0; this.cy = 0; // tâm vùng nhìn (trừ phần HUD che)
    }
    resize(vw, vh, W, H, keep, inset) {
      this.vw = vw; this.vh = vh;
      const i = inset || { l: 16, t: 16, r: 16, b: 16 };
      const aw = Math.max(50, vw - i.l - i.r), ah = Math.max(50, vh - i.t - i.b);
      this.aw = aw; this.ah = ah;
      this.cx = i.l + aw / 2;
      this.cy = i.t + ah / 2;
      const oldFit = this.fit;
      this.fit = Math.min(aw / W, ah / H);
      if (!keep) { this.reset(W, H); return; }
      this.s *= this.fit / oldFit;
    }
    reset(W, H) { this.s = this.fit; this.x = W / 2; this.y = H / 2; }
    get min() { return this.fit * 0.6; }
    get max() { return this.fit * 10; }
    toWorld(sx, sy) { return [(sx - this.cx) / this.s + this.x, (sy - this.cy) / this.s + this.y]; }
    zoomAt(sx, sy, factor) {
      const ns = Math.min(this.max, Math.max(this.min, this.s * factor));
      const [wx, wy] = this.toWorld(sx, sy);
      this.s = ns;
      // giữ điểm dưới con trỏ đứng yên
      this.x = wx - (sx - this.cx) / ns;
      this.y = wy - (sy - this.cy) / ns;
    }
    pan(dx, dy) { this.x -= dx / this.s; this.y -= dy / this.s; }
    clamp(W, H) {
      const mx = this.aw / 2 / this.s, my = this.ah / 2 / this.s;
      this.x = W > mx * 2 ? Math.min(W - mx + 60 / this.s, Math.max(mx - 60 / this.s, this.x)) : W / 2;
      this.y = H > my * 2 ? Math.min(H - my + 60 / this.s, Math.max(my - 60 / this.s, this.y)) : H / 2;
    }
  }

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      this.g = canvas.getContext('2d');
      this.cam = new Camera();
      this.sprites = [];
      this.highlight = -1;
    }
    setSim(sim, mode) {
      this.sim = sim;
      this.mode = mode;
      this.sprites = sim.types.map((t) => GameData.makeSprite(t, mode.badge, 160));
      this.resize(false);
    }
    resize(keep) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = this.cv.clientWidth, h = this.cv.clientHeight;
      this.dpr = dpr;
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
      if (this.sim) this.cam.resize(w, h, this.sim.W, this.sim.H, keep, this.insets ? this.insets() : null);
    }
    draw() {
      const { g, cam, sim, dpr } = this;
      if (!sim) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#0d1020';
      g.fillRect(0, 0, cam.vw, cam.vh);

      const s = cam.s;
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cam.cx - cam.x * s), dpr * (cam.cy - cam.y * s));

      // sân
      g.shadowColor = 'rgba(0,0,0,0.5)';
      g.shadowBlur = 30;
      g.fillStyle = '#ecebe6';
      g.fillRect(0, 0, sim.W, sim.H);
      g.shadowBlur = 0;
      g.shadowColor = 'transparent';

      // lưới mờ
      const step = 100;
      g.strokeStyle = 'rgba(30,30,60,0.06)';
      g.lineWidth = 1 / s;
      g.beginPath();
      for (let x = step; x < sim.W; x += step) { g.moveTo(x, 0); g.lineTo(x, sim.H); }
      for (let y = step; y < sim.H; y += step) { g.moveTo(0, y); g.lineTo(sim.W, y); }
      g.stroke();

      // hiệu ứng hấp thụ
      for (const e of sim.effects) {
        const k = e.t / 0.5;
        g.globalAlpha = (1 - k) * 0.7;
        g.strokeStyle = e.c;
        g.lineWidth = 3 * (1 - k) + 0.5;
        g.beginPath();
        g.arc(e.x, e.y, sim.r * (1 + k * 2.2), 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;

      // unit
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      const r = sim.r, hl = this.highlight;
      for (const u of sim.units) {
        const size = r * 2 * (1 + u.pulse * 0.45);
        g.globalAlpha = hl >= 0 && u.t !== hl ? 0.16 : 1;
        g.drawImage(this.sprites[u.t], u.x - size / 2, u.y - size / 2, size, size);
      }
      g.globalAlpha = 1;
    }
  }

  window.Renderer = Renderer;
})();
