/* Bộ mô phỏng: di chuyển, va chạm, hấp thụ, điều kiện kết thúc. Không phụ thuộc DOM. */
(function () {
  'use strict';

  const STEP = 1 / 60; // bước thời gian cố định

  class Sim {
    /**
     * cfg = {
     *   types: [{id,name,emoji,color}], counts: [n...], beats: {id:[id...]},
     *   speed: px/giây, radius: px, spawn: 'cluster'|'random', aspect: w/h
     * }
     */
    constructor(cfg) {
      this.cfg = cfg;
      this.types = cfg.types;
      const T = this.types.length;
      const idx = {};
      this.types.forEach((t, i) => (idx[t.id] = i));

      // hệ số sát thương a -> b theo bảng tương khắc
      const mult = (a, b) => {
        const A = this.types[a].id, B = this.types[b].id;
        if ((cfg.beats[A] || []).includes(B)) return 2;
        if (((cfg.immune || {})[A] || []).includes(B)) return 0;
        if (((cfg.resist || {})[A] || []).includes(B)) return 0.5;
        return 1;
      };
      // 3 giai đoạn luật ăn (eat[a*T+b] = 1 nếu a ăn được b):
      //  1) chính thức: chỉ khi a siêu hiệu quả lên b
      //  2) hiệp phụ: a gây sát thương lên b nhiều hơn b gây lên a (tính cả kháng/miễn nhiễm)
      //  3) đấu tay đôi: chạm nhau là 50/50
      this.rules = [new Uint8Array(T * T), new Uint8Array(T * T), new Uint8Array(T * T)];
      for (let a = 0; a < T; a++) {
        for (let b = 0; b < T; b++) {
          if (a === b) continue;
          if (mult(a, b) === 2) this.rules[0][a * T + b] = 1;
          if (mult(a, b) > mult(b, a)) this.rules[1][a * T + b] = 1;
          this.rules[2][a * T + b] = 1;
        }
      }
      this.overtime = cfg.overtime !== false;
      this.setPhase(0);

      this.r = cfg.radius;
      this.maxSpeed = cfg.speed;
      this.fearR = Math.max(60, this.r * 5);
      this.fleeW = cfg.fleeW != null ? cfg.fleeW : 0.6;

      // kích thước đấu trường tỉ lệ với tổng số unit
      const N = cfg.counts.reduce((s, n) => s + n, 0);
      const area = Math.max(0.75e6, N * this.r * this.r * 38);
      const aspect = Math.min(2.2, Math.max(0.55, cfg.aspect || 1.6));
      this.W = Math.round(Math.sqrt(area * aspect));
      this.H = Math.round(this.W / aspect);

      this.time = 0;
      this.conversions = 0;
      this.effects = [];
      this.history = [];
      this.histEvery = 0.5;
      this.histAcc = 0;
      this.over = false;
      this.result = null;
      this.acc = 0;

      this.buckets = this.types.map(() => []);
      this.counts = new Array(T).fill(0);
      this.spawn(cfg.counts, cfg.spawn);
      this.recordHistory();
    }

    setPhase(p) {
      const T = this.types.length;
      this.phase = p;
      this.eat = this.rules[p];
      this.preyOf = [];
      this.predOf = [];
      for (let a = 0; a < T; a++) { this.preyOf.push([]); this.predOf.push([]); }
      for (let a = 0; a < T; a++)
        for (let b = 0; b < T; b++)
          if (this.eat[a * T + b]) {
            this.preyOf[a].push(b);
            // giai đoạn 3 ai cũng là "kẻ săn" của nhau -> không né nữa
            if (p < 2) this.predOf[b].push(a);
          }
    }

    hasPairs(alive) {
      const T = this.types.length;
      for (const a of alive) for (const b of alive) if (this.eat[a * T + b]) return true;
      return false;
    }

    spawn(counts, mode) {
      const { W, H, r } = this;
      this.units = [];
      const T = this.types.length;
      const pad = r * 2;
      // tâm cụm: rải đều trên vòng elip + xáo trộn
      const order = [...Array(T).keys()].sort(() => Math.random() - 0.5);
      const centers = [];
      for (let k = 0; k < T; k++) {
        const ang = (k / T) * Math.PI * 2 + Math.random() * 0.4;
        const ring = T > 8 && k % 2 ? 0.22 : 0.36;
        centers[order[k]] = [W / 2 + Math.cos(ang) * W * ring, H / 2 + Math.sin(ang) * H * ring];
      }
      for (let t = 0; t < T; t++) {
        const n = counts[t];
        const spread = Math.max(r * 3, Math.sqrt(n) * r * 2.4);
        for (let i = 0; i < n; i++) {
          let x, y;
          if (mode === 'random') {
            x = pad + Math.random() * (W - pad * 2);
            y = pad + Math.random() * (H - pad * 2);
          } else {
            const a = Math.random() * Math.PI * 2;
            const d = Math.sqrt(Math.random()) * spread;
            x = centers[t][0] + Math.cos(a) * d;
            y = centers[t][1] + Math.sin(a) * d;
          }
          x = Math.min(W - pad, Math.max(pad, x));
          y = Math.min(H - pad, Math.max(pad, y));
          const wa = Math.random() * Math.PI * 2;
          this.units.push({
            x, y, vx: 0, vy: 0, t,
            wa, // góc lang thang
            sp: 0.85 + Math.random() * 0.3, // tốc độ riêng mỗi unit
            pulse: 0,
          });
          this.counts[t]++;
        }
      }
      this.N = this.units.length;
      // lưới va chạm
      this.cell = r * 2;
      this.cols = Math.ceil(W / this.cell) + 1;
      this.rows = Math.ceil(H / this.cell) + 1;
      this.head = new Int32Array(this.cols * this.rows);
      this.next = new Int32Array(this.N);
    }

    /** Chạy mô phỏng với dt thực (giây) * hệ số tốc độ */
    advance(dt) {
      if (this.over) return;
      this.acc += Math.min(dt, 0.25);
      let n = 0;
      while (this.acc >= STEP && n < 40 && !this.over) {
        this.step(STEP);
        this.acc -= STEP;
        n++;
      }
      if (n >= 40) this.acc = 0;
    }

    step(dt) {
      const { units, r, W, H } = this;
      const buckets = this.buckets;
      for (const b of buckets) b.length = 0;
      for (const u of units) buckets[u.t].push(u);

      const fearR = this.fearR, fearR2 = fearR * fearR;
      const margin = r * 4;
      const maxSp = this.maxSpeed;
      const turn = Math.min(1, 3.5 * dt);

      for (const u of units) {
        const t = u.t;
        // con mồi gần nhất
        let best = Infinity, tx = 0, ty = 0, hasPrey = false;
        for (const pt of this.preyOf[t]) {
          const arr = buckets[pt];
          for (let i = 0; i < arr.length; i++) {
            const v = arr[i];
            const dx = v.x - u.x, dy = v.y - u.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; tx = dx; ty = dy; hasPrey = true; }
          }
        }
        // né kẻ săn mồi ở gần
        let fx = 0, fy = 0, threat = 0;
        for (const qt of this.predOf[t]) {
          const arr = buckets[qt];
          for (let i = 0; i < arr.length; i++) {
            const v = arr[i];
            const dx = u.x - v.x, dy = u.y - v.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < fearR2 && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const w = 1 - d / fearR;
              fx += (dx / d) * w;
              fy += (dy / d) * w;
              threat += w;
            }
          }
        }

        u.wa += (Math.random() - 0.5) * 6 * dt;
        let dx = Math.cos(u.wa) * 0.3, dy = Math.sin(u.wa) * 0.3;
        if (hasPrey) {
          const d = Math.sqrt(best) || 1;
          dx += tx / d;
          dy += ty / d;
        } else {
          // không còn mồi: trôi nhẹ về giữa sân
          dx += (W / 2 - u.x) / W * 0.4;
          dy += (H / 2 - u.y) / H * 0.4;
        }
        if (threat > 0) {
          dx += fx * this.fleeW;
          dy += fy * this.fleeW;
        }
        // tránh tường
        if (u.x < margin) dx += (margin - u.x) / margin * 1.2;
        else if (u.x > W - margin) dx -= (u.x - (W - margin)) / margin * 1.2;
        if (u.y < margin) dy += (margin - u.y) / margin * 1.2;
        else if (u.y > H - margin) dy -= (u.y - (H - margin)) / margin * 1.2;

        const len = Math.hypot(dx, dy) || 1;
        const s = maxSp * u.sp * (hasPrey || threat > 0 ? 1 : 0.45);
        u.vx += ((dx / len) * s - u.vx) * turn;
        u.vy += ((dy / len) * s - u.vy) * turn;
      }

      // di chuyển + giữ trong sân
      for (const u of units) {
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        if (u.x < r) { u.x = r; u.vx = Math.abs(u.vx); }
        else if (u.x > W - r) { u.x = W - r; u.vx = -Math.abs(u.vx); }
        if (u.y < r) { u.y = r; u.vy = Math.abs(u.vy); }
        else if (u.y > H - r) { u.y = H - r; u.vy = -Math.abs(u.vy); }
        if (u.pulse > 0) u.pulse = Math.max(0, u.pulse - dt * 2.5);
      }

      this.collide();

      // hiệu ứng
      for (const e of this.effects) e.t += dt;
      if (this.effects.length) this.effects = this.effects.filter((e) => e.t < 0.5);

      this.time += dt;
      this.histAcc += dt;
      if (this.histAcc >= this.histEvery) {
        this.histAcc = 0;
        this.recordHistory();
      }
      this.checkEnd();
    }

    collide() {
      const { units, cell, cols, rows, head, next, r, eat } = this;
      const T = this.types.length;
      head.fill(-1);
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const cx = Math.min(cols - 1, (u.x / cell) | 0);
        const cy = Math.min(rows - 1, (u.y / cell) | 0);
        const k = cy * cols + cx;
        next[i] = head[k];
        head[k] = i;
      }
      const hitR = r * 2, hitR2 = hitR * hitR;
      const sepR = r * 2.05, sepR2 = sepR * sepR;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const cx = Math.min(cols - 1, (u.x / cell) | 0);
        const cy = Math.min(rows - 1, (u.y / cell) | 0);
        for (let oy = -1; oy <= 1; oy++) {
          const yy = cy + oy;
          if (yy < 0 || yy >= rows) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const xx = cx + ox;
            if (xx < 0 || xx >= cols) continue;
            for (let j = head[yy * cols + xx]; j !== -1; j = next[j]) {
              if (j <= i) continue;
              const v = units[j];
              let dx = v.x - u.x, dy = v.y - u.y;
              const d2 = dx * dx + dy * dy;
              if (d2 >= sepR2) continue;
              if (u.t !== v.t && d2 < hitR2) {
                const ab = eat[u.t * T + v.t], ba = eat[v.t * T + u.t];
                if (ab && ba) {
                  // đấu tay đôi: phe đông quân hơn thắng, bằng nhau thì 50/50
                  const cu = this.counts[u.t], cv = this.counts[v.t];
                  const uWins = cu === cv ? Math.random() < 0.5 : cu > cv;
                  if (uWins) this.convert(v, u.t); else this.convert(u, v.t);
                } else if (ab) this.convert(v, u.t);
                else if (ba) this.convert(u, v.t);
              }
              // đẩy nhẹ cho khỏi chồng lên nhau
              const d = Math.sqrt(d2) || 0.01;
              if (d2 < 0.0001) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; }
              const push = (sepR - d) * 0.25;
              const nx = dx / d, ny = dy / d;
              u.x -= nx * push; u.y -= ny * push;
              v.x += nx * push; v.y += ny * push;
            }
          }
        }
      }
    }

    convert(u, t) {
      this.counts[u.t]--;
      this.counts[t]++;
      u.t = t;
      u.pulse = 1;
      this.conversions++;
      if (this.effects.length < 300) this.effects.push({ x: u.x, y: u.y, c: this.types[t].color, t: 0 });
    }

    recordHistory() {
      this.history.push({ t: this.time, c: this.counts.slice() });
      if (this.history.length > 1200) {
        // nén lịch sử: giữ 1/2 số điểm
        this.history = this.history.filter((_, i) => i % 2 === 0);
        this.histEvery *= 2;
      }
    }

    alive() {
      const a = [];
      for (let i = 0; i < this.counts.length; i++) if (this.counts[i] > 0) a.push(i);
      return a;
    }

    checkEnd() {
      const alive = this.alive();
      if (alive.length <= 1) {
        this.finish({ kind: 'win', winner: alive[0] });
        return;
      }
      if (this.hasPairs(alive)) return;
      // bế tắc: không còn cặp nào ăn được nhau
      if (!this.overtime) {
        this.finish({ kind: 'stalemate', survivors: alive });
        return;
      }
      while (this.phase < 2 && !this.hasPairs(alive)) this.setPhase(this.phase + 1);
      this.phaseAt = this.time;
      if (this.onPhase) this.onPhase(this.phase);
    }

    finish(res) {
      this.over = true;
      this.result = res;
      this.recordHistory();
    }
  }

  /** Phân tích trước trận: phe không thể bị ăn, phe không ăn được ai. */
  function analyze(typeIds, beats) {
    const set = new Set(typeIds);
    const unkillable = [], harmless = [];
    for (const id of typeIds) {
      const eatsSomeone = (beats[id] || []).some((x) => x !== id && set.has(x));
      const eatenBySomeone = typeIds.some((o) => o !== id && (beats[o] || []).includes(id));
      if (!eatenBySomeone) unkillable.push(id);
      if (!eatsSomeone) harmless.push(id);
    }
    return { unkillable, harmless };
  }

  window.Sim = Sim;
  window.SimAnalyze = analyze;
})();
