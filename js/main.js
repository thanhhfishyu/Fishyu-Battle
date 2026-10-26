/* Giao diện: màn thiết lập, vòng lặp trận đấu, zoom/kéo, màn kết quả. */
(function () {
  'use strict';
  const { MODES, makeSprite } = GameData;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // ---------------- Trạng thái thiết lập (lưu lại trong trình duyệt) ----------------
  const DEFAULT = {
    mode: 'rps',
    speed: 30,
    size: 14,
    spawn: 'cluster',
    overtime: 1,
    all: 17,
    sel: { rps: {}, poke: {} },
    cnt: { rps: {}, poke: {} },
  };
  let S = load();
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem('fishyu-battle') || 'null');
      if (raw && raw.sel && raw.cnt) return Object.assign({}, DEFAULT, raw);
    } catch (e) { /* bỏ qua */ }
    const s = JSON.parse(JSON.stringify(DEFAULT));
    MODES.rps.types.forEach((t) => { s.sel.rps[t.id] = true; s.cnt.rps[t.id] = 17; });
    MODES.poke.types.forEach((t) => { s.sel.poke[t.id] = true; s.cnt.poke[t.id] = 15; });
    return s;
  }
  function save() {
    try { localStorage.setItem('fishyu-battle', JSON.stringify(S)); } catch (e) { /* bỏ qua */ }
  }
  const sel = (id) => !!S.sel[S.mode][id];
  const cnt = (id) => Math.max(1, Math.min(200, S.cnt[S.mode][id] || S.all));

  // ảnh nhỏ cho thẻ (cache)
  const iconCache = {};
  function icon(modeId, t) {
    const k = modeId + ':' + t.id;
    if (!iconCache[k]) iconCache[k] = makeSprite(t, MODES[modeId].badge, 96).toDataURL();
    return iconCache[k];
  }

  // ---------------- Màn thiết lập ----------------
  function renderSetup() {
    const mode = MODES[S.mode];
    $$('.mode').forEach((b) => {
      b.classList.toggle('on', b.dataset.mode === S.mode);
      b.setAttribute('aria-checked', b.dataset.mode === S.mode);
    });
    $('#quick').classList.toggle('hidden', S.mode !== 'poke');
    $('#allCount').value = S.all;
    $('#allCountOut').textContent = S.all;
    segOn('#speedSeg', S.speed);
    segOn('#sizeSeg', S.size);
    segOn('#spawnSeg', S.spawn);
    segOn('#otSeg', S.overtime);
    $('#otOpt').classList.toggle('hidden', S.mode !== 'poke');

    const byId = {};
    mode.types.forEach((t) => (byId[t.id] = t));
    const wrap = $('#types');
    wrap.innerHTML = '';
    for (const t of mode.types) {
      const card = document.createElement('div');
      card.className = 'tcard' + (sel(t.id) ? ' on' : '');
      card.style.setProperty('--c', t.color);
      const beats = (mode.beats[t.id] || []).filter((x) => x !== t.id);
      const beatsHtml = beats.length
        ? 'Ăn: ' + beats.map((b) => `<img src="${icon(S.mode, byId[b])}" title="${byId[b].name}" alt="${byId[b].name}">`).join('')
        : '<span>Không ăn được ai</span>';
      card.innerHTML = `
        <button class="tcard-main" type="button">
          <img src="${icon(S.mode, t)}" alt="">
          <span class="tcard-name">${t.name}</span>
          <span class="tcard-check">${sel(t.id) ? '✓' : ''}</span>
        </button>
        <div class="tcard-beats">${beatsHtml}</div>
        <div class="stepper">
          <button type="button" data-d="-1" aria-label="Bớt">−</button>
          <input type="number" min="1" max="200" value="${cnt(t.id)}" aria-label="Số unit ${t.name}">
          <button type="button" data-d="1" aria-label="Thêm">+</button>
        </div>`;
      card.querySelector('.tcard-main').onclick = () => {
        S.sel[S.mode][t.id] = !sel(t.id);
        save(); renderSetup();
      };
      const inp = card.querySelector('input');
      card.querySelectorAll('.stepper button').forEach((b) => {
        b.onclick = () => {
          S.cnt[S.mode][t.id] = Math.max(1, Math.min(200, cnt(t.id) + +b.dataset.d));
          inp.value = cnt(t.id);
          save(); updateSummary();
        };
      });
      inp.onchange = () => {
        S.cnt[S.mode][t.id] = Math.max(1, Math.min(200, parseInt(inp.value, 10) || 1));
        inp.value = cnt(t.id);
        save(); updateSummary();
      };
      wrap.appendChild(card);
    }
    updateSummary();
  }

  function selectedTypes() {
    return MODES[S.mode].types.filter((t) => sel(t.id));
  }

  function updateSummary() {
    const mode = MODES[S.mode];
    const ts = selectedTypes();
    const total = ts.reduce((s, t) => s + cnt(t.id), 0);
    $('#summary').innerHTML = `<b>${ts.length}</b> phe · <b>${total}</b> unit`;
    const warn = $('#warn');
    warn.className = 'warn';
    let msg = '';
    let ok = ts.length >= 2;
    if (ts.length < 2) {
      msg = 'Cần chọn ít nhất 2 phe.';
      warn.className = 'warn err';
    } else if (total > 1500) {
      msg = 'Quá nhiều unit (tối đa 1500).';
      warn.className = 'warn err';
      ok = false;
    } else {
      const ids = ts.map((t) => t.id);
      const a = SimAnalyze(ids, mode.beats);
      const nm = (id) => mode.types.find((t) => t.id === id).name;
      if (a.unkillable.length >= 2) {
        msg = S.overtime
          ? `ℹ ${a.unkillable.map(nm).join(', ')} không bị phe nào khắc → nhiều khả năng sẽ phải đá hiệp phụ.`
          : `⚠ ${a.unkillable.map(nm).join(', ')} không bị phe nào khắc → không thể còn 1 phe duy nhất, trận sẽ kết thúc hoà.`;
      } else if (a.unkillable.length === 1) {
        msg = `ℹ ${nm(a.unkillable[0])} không bị phe nào khắc → khó bị loại trong hiệp chính.`;
      } else if (a.harmless.length) {
        msg = `ℹ ${a.harmless.map(nm).join(', ')} không ăn được phe nào trong trận.`;
      }
    }
    warn.textContent = msg;
    $('#startBtn').disabled = !ok;
  }

  function segOn(sel, v) {
    $$(sel + ' button').forEach((b) => b.classList.toggle('on', String(b.dataset.v) === String(v)));
  }
  function bindSeg(sel, key, cast) {
    $$(sel + ' button').forEach((b) => {
      b.onclick = () => { S[key] = cast(b.dataset.v); save(); segOn(sel, S[key]); };
    });
  }

  $$('.mode').forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; save(); renderSetup(); }));
  bindSeg('#speedSeg', 'speed', Number);
  bindSeg('#sizeSeg', 'size', Number);
  bindSeg('#spawnSeg', 'spawn', String);
  bindSeg('#otSeg', 'overtime', Number);
  $$('#otSeg button').forEach((b) => b.addEventListener('click', updateSummary));
  $('#allCount').oninput = (e) => {
    S.all = +e.target.value;
    $('#allCountOut').textContent = S.all;
    MODES[S.mode].types.forEach((t) => (S.cnt[S.mode][t.id] = S.all));
    $$('#types input').forEach((i) => (i.value = S.all));
    save(); updateSummary();
  };
  $$('#quick button').forEach((b) => {
    b.onclick = () => {
      const types = MODES[S.mode].types;
      if (b.dataset.q === 'all') types.forEach((t) => (S.sel[S.mode][t.id] = true));
      if (b.dataset.q === 'none') types.forEach((t) => (S.sel[S.mode][t.id] = false));
      if (b.dataset.q === 'rand') randomPick(+$('#randN').value);
      save(); renderSetup();
    };
  });

  // chọn ngẫu nhiên n hệ, ưu tiên bộ có thể ra 1 người thắng
  function randomPick(n) {
    const mode = MODES[S.mode];
    let best = null;
    for (let tries = 0; tries < 400; tries++) {
      const ids = mode.types.map((t) => t.id).sort(() => Math.random() - 0.5).slice(0, n);
      const a = SimAnalyze(ids, mode.beats);
      if (a.unkillable.length === 0 && a.harmless.length === 0) { best = ids; break; }
      if (!best && a.unkillable.length === 0) best = ids;
    }
    if (!best) best = mode.types.map((t) => t.id).sort(() => Math.random() - 0.5).slice(0, n);
    mode.types.forEach((t) => (S.sel[S.mode][t.id] = best.includes(t.id)));
  }

  // ---------------- Trận đấu ----------------
  const cv = $('#cv');
  const R = new Renderer(cv);
  // phần màn hình bị HUD che, để camera canh sân vào giữa vùng còn trống
  R.insets = () => {
    const pop = $('#pop').getBoundingClientRect();
    const top = $('.hud-top').getBoundingClientRect();
    const narrow = window.innerWidth <= 720;
    return narrow
      ? { l: 10, t: top.bottom + 8, r: 10, b: window.innerHeight - Math.min(pop.top, $('.zoom').getBoundingClientRect().top) + 8 }
      : { l: pop.right + 14, t: top.bottom + 10, r: 70, b: 16 };
  };
  let sim = null, mode = null, warp = 1, paused = false, raf = 0, last = 0, shown = false;
  let rows = [];

  $('#startBtn').onclick = startBattle;

  function startBattle() {
    const ts = selectedTypes();
    if (ts.length < 2) return;
    mode = MODES[S.mode];
    $('#setup').classList.add('hidden');
    $('#game').classList.remove('hidden');
    $('#result').classList.add('hidden');
    window.scrollTo(0, 0);
    sim = new Sim({
      types: ts,
      counts: ts.map((t) => cnt(t.id)),
      beats: mode.beats,
      resist: mode.resist,
      immune: mode.immune,
      overtime: S.mode === 'rps' || !!S.overtime,
      speed: S.speed,
      radius: S.size,
      spawn: S.spawn,
      aspect: (() => {
        const i = R.insets();
        return (cv.clientWidth - i.l - i.r) / Math.max(1, cv.clientHeight - i.t - i.b);
      })(),
    });
    sim.onPhase = showPhase;
    $('#banner').classList.add('hidden');
    R.highlight = -1;
    R.setSim(sim, mode);
    buildPop();
    R.resize(false);
    paused = false; shown = false;
    $('#pauseBtn').textContent = '⏸';
    segOn('#warpSeg', warp);
    $('#tip').classList.remove('fade');
    setTimeout(() => $('#tip').classList.add('fade'), 5000);
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  let bannerT = 0;
  function showPhase(p) {
    const b = $('#banner');
    b.innerHTML = p === 1
      ? 'HIỆP PHỤ!<small>Hết hệ khắc chế — giờ xét cả kháng &amp; miễn nhiễm</small>'
      : 'ĐẤU TAY ĐÔI!<small>Phe đông quân hơn sẽ nuốt phe ít hơn</small>';
    b.classList.remove('hidden');
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(bannerT);
    bannerT = setTimeout(() => b.classList.add('hidden'), 4500);
  }

  function loop(now) {
    const dt = (now - last) / 1000;
    last = now;
    if (!paused && sim && !sim.over) sim.advance(dt * warp);
    R.cam.clamp(sim.W, sim.H);
    R.draw();
    updateHud();
    if (sim.over && !shown) {
      shown = true;
      setTimeout(showResult, 700);
    }
    raf = requestAnimationFrame(loop);
  }

  function buildPop() {
    const pop = $('#pop');
    pop.innerHTML = '';
    rows = sim.types.map((t, i) => {
      const b = document.createElement('button');
      b.className = 'prow';
      b.style.setProperty('--c', t.color);
      b.title = 'Bấm để soi phe ' + t.name;
      b.innerHTML = `<img src="${R.sprites[i].toDataURL()}" alt=""><span class="pn">${t.name}</span><span class="pc">0</span><span class="pb"><i></i></span>`;
      b.onclick = () => {
        R.highlight = R.highlight === i ? -1 : i;
        rows.forEach((r, k) => r.el.classList.toggle('hl', k === R.highlight));
      };
      pop.appendChild(b);
      return { el: b, c: b.querySelector('.pc'), bar: b.querySelector('.pb i'), last: -1 };
    });
  }

  let hudT = 0;
  function updateHud() {
    const now = performance.now();
    if (now - hudT < 120) return;
    hudT = now;
    const t = Math.floor(sim.time);
    $('#clock').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    $('#zLbl').textContent = Math.round((R.cam.s / R.cam.fit) * 100) + '%';
    const N = sim.N;
    const order = sim.counts.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0]);
    order.forEach(([c, i], k) => {
      const r = rows[i];
      r.el.style.order = k;
      if (r.last !== c) {
        r.last = c;
        r.c.textContent = c;
        r.bar.style.width = (c / N) * 100 + '%';
        r.el.classList.toggle('dead', c === 0);
      }
    });
  }

  // nút HUD
  $('#pauseBtn').onclick = togglePause;
  function togglePause() {
    if (!sim || sim.over) return;
    paused = !paused;
    $('#pauseBtn').textContent = paused ? '▶' : '⏸';
  }
  $$('#warpSeg button').forEach((b) => (b.onclick = () => { warp = +b.dataset.v; segOn('#warpSeg', warp); }));
  $('#againBtn').onclick = startBattle;
  $('#resAgain').onclick = startBattle;
  $('#backBtn').onclick = backToSetup;
  $('#resBack').onclick = backToSetup;
  $('#resView').onclick = () => $('#result').classList.add('hidden');
  function backToSetup() {
    cancelAnimationFrame(raf);
    sim = null;
    $('#game').classList.add('hidden');
    $('#setup').classList.remove('hidden');
    renderSetup();
  }

  // ---------------- Zoom & kéo ----------------
  $('#zIn').onclick = () => R.cam.zoomAt(R.cam.cx, R.cam.cy, 1.35);
  $('#zOut').onclick = () => R.cam.zoomAt(R.cam.cx, R.cam.cy, 1 / 1.35);
  $('#zFit').onclick = () => R.cam.reset(sim.W, sim.H);

  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    R.cam.zoomAt(e.clientX - rect.left, e.clientY - rect.top, k);
  }, { passive: false });

  const ptrs = new Map();
  let pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cv.classList.add('dragging');
    if (ptrs.size === 2) pinch = pinchState();
  });
  cv.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    if (ptrs.size === 1) {
      R.cam.pan(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
    } else {
      p.x = e.clientX; p.y = e.clientY;
      const now = pinchState();
      if (pinch) {
        const rect = cv.getBoundingClientRect();
        R.cam.pan(now.cx - pinch.cx, now.cy - pinch.cy);
        R.cam.zoomAt(now.cx - rect.left, now.cy - rect.top, now.d / pinch.d);
      }
      pinch = now;
    }
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    pinch = ptrs.size === 2 ? pinchState() : null;
    if (!ptrs.size) cv.classList.remove('dragging');
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', (e) => {
    const rect = cv.getBoundingClientRect();
    R.cam.zoomAt(e.clientX - rect.left, e.clientY - rect.top, 2);
  });
  function pinchState() {
    const [a, b] = [...ptrs.values()];
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  window.addEventListener('resize', () => { if (sim) R.resize(true); });
  window.addEventListener('keydown', (e) => {
    if (!sim || $('#game').classList.contains('hidden')) return;
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
    else if (e.key === '+' || e.key === '=') $('#zIn').click();
    else if (e.key === '-' || e.key === '_') $('#zOut').click();
    else if (e.key === '0') $('#zFit').click();
    else if (e.key === 'r' || e.key === 'R') startBattle();
    else if (e.key === 'Escape') backToSetup();
  });

  // ---------------- Màn kết quả ----------------
  function fmtTime(s) {
    s = Math.round(s);
    return s >= 60 ? `${Math.floor(s / 60)} phút ${s % 60} giây` : `${s} giây`;
  }
  function showResult() {
    if (!sim) return;
    const res = sim.result;
    const hero = $('#resHero');
    hero.innerHTML = '';
    const tag = $('#resTag');
    if (res.kind === 'win') {
      const t = sim.types[res.winner];
      tag.textContent = 'CHIẾN THẮNG';
      tag.classList.remove('stale');
      hero.className = 'result-hero';
      hero.innerHTML = `<img src="${R.sprites[res.winner].toDataURL()}" alt="">`;
      $('#resTitle').textContent = t.name + ' thắng!';
      $('#resTitle').style.color = t.color;
    } else {
      tag.textContent = 'BẾ TẮC';
      tag.classList.add('stale');
      hero.className = 'result-hero many';
      hero.innerHTML = res.survivors.map((i) => `<img src="${R.sprites[i].toDataURL()}" alt="">`).join('');
      $('#resTitle').textContent = res.survivors.map((i) => `${sim.types[i].name} (${sim.counts[i]})`).join(' · ');
      $('#resTitle').style.color = '';
    }
    const sub = res.kind === 'win'
      ? `Thâu tóm toàn bộ ${sim.N} unit sau ${fmtTime(sim.time)} · ${sim.conversions} lượt hấp thụ`
      : `Không còn phe nào khắc chế được nhau · ${fmtTime(sim.time)} · ${sim.conversions} lượt hấp thụ`;
    $('#resSub').textContent = sub;
    drawChart();
    $('#result').classList.remove('hidden');
  }

  // biểu đồ miền chồng: tỉ lệ mỗi phe theo thời gian
  function drawChart() {
    const c = $('#chart');
    const g = c.getContext('2d');
    const W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    const hist = sim.history;
    const T = sim.types.length;
    const N = sim.N;
    const tMax = Math.max(0.001, hist[hist.length - 1].t);
    const xs = hist.map((h) => (h.t / tMax) * W);
    const base = new Array(hist.length).fill(0);
    for (let k = 0; k < T; k++) {
      g.beginPath();
      for (let i = 0; i < hist.length; i++) g.lineTo(xs[i], H - ((base[i] + hist[i].c[k]) / N) * H);
      for (let i = hist.length - 1; i >= 0; i--) g.lineTo(xs[i], H - (base[i] / N) * H);
      g.closePath();
      g.fillStyle = sim.types[k].color;
      g.fill();
      for (let i = 0; i < hist.length; i++) base[i] += hist[i].c[k];
    }
    $('#legend').innerHTML = sim.types.map((t) => `<span><i style="background:${t.color}"></i>${t.name}</span>`).join('');
  }

  renderSetup();
})();
