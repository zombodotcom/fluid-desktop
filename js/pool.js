// Desktop Pool: your desktop icons become pool balls on the fluid.
// Triple-click empty space (or Customise > Pool Mode) to play. Drag anywhere to aim, release to shoot.
// Screen corners and top/bottom middles are pockets. Double-click a ball still opens it.
(function () {
  "use strict";
  const FD = window.FlowDesktop;
  if (!FD) return;
  const { icons, settings, burst, fluidSplat, showToast } = FD;
  const TAU = Math.PI * 2;

  const cv = document.createElement("canvas");
  cv.id = "pool-table";
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;display:none";
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  const hud = document.createElement("div");
  hud.id = "pool-hud";
  hud.innerHTML = `<span id="pool-stat">🎱 DESKTOP POOL</span><button data-p="rack" title="Re-rack">↺</button><button data-p="exit" title="Exit pool">✕</button>`;
  document.body.appendChild(hud);
  const st = document.createElement("style");
  st.textContent = `
    #pool-hud { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 7; display: none; align-items: center; gap: 8px;
      padding: 6px 8px 6px 16px; border-radius: 999px; background: rgba(10,12,20,.6); backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,.15); font: 600 14px "Segoe UI", sans-serif; color: #fff; letter-spacing: .5px; }
    #pool-hud button { width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(255,255,255,.2); background: rgba(255,255,255,.08);
      color: #fff; font: 600 15px "Segoe UI", sans-serif; cursor: pointer; }
    #pool-hud button:hover { background: rgba(94,231,255,.35); }
    #pool-hud button[data-p=exit]:hover { background: #e81123; }
    body.pool #pool-hud { display: flex; }
    body.pool .ficon span { display: none; }
    body.pool .ficon .orb { border-radius: 50%;
      background: radial-gradient(circle at 34% 28%, rgba(255,255,255,.55), rgba(var(--c), .55) 32%, rgba(var(--c), .25) 62%, rgba(0,0,0,.55) 100%);
      box-shadow: 0 8px 16px rgba(0,0,0,.55), inset 0 -6px 12px rgba(0,0,0,.35); }
    body.pool .ficon .orb::before { display: none; }
    body.pool .ficon img { width: calc(var(--sz) * .62); height: calc(var(--sz) * .62); }
  `;
  document.head.appendChild(st);

  let on = false, balls = [], cue = null, aim = null, shots = 0, potted = 0, total = 0, clearT = 0;
  const POCKET_R = () => R() * 1.55;
  const R = () => settings.size / 2;
  const table = () => ({ x0: 14, y0: 14, x1: innerWidth - 14, y1: innerHeight - 62 }); // keep clear of the taskbar
  function pockets() {
    const t = table(), mx = (t.x0 + t.x1) / 2;
    return [[t.x0, t.y0], [mx, t.y0 - 4], [t.x1, t.y0], [t.x0, t.y1], [mx, t.y1 + 4], [t.x1, t.y1]];
  }

  function rack() {
    const t = table(), r = R(), d = r * 2.06;
    const list = [...icons.values()].filter(s => s.home);
    total = list.length; potted = 0; shots = 0; clearT = 0;
    const apexX = t.x0 + (t.x1 - t.x0) * .66, cy = (t.y0 + t.y1) / 2;
    let i = 0;
    for (let row = 0; i < list.length; row++) {
      for (let k = 0; k <= row && i < list.length; k++, i++) {
        const s = list[i];
        s.px = apexX + row * d * .866; s.py = cy + (k - row / 2) * d;
        s.vx = s.vy = 0; s.potted = false; s.poolScale = 1; s.el.style.opacity = 1; s.rot = Math.random() * 360;
      }
    }
    balls = list;
    cue = { px: t.x0 + (t.x1 - t.x0) * .22, py: cy, vx: 0, vy: 0, potted: false, scale: 1, rgb: [235, 245, 255] };
    stat();
  }
  function stat(extra) {
    document.getElementById("pool-stat").textContent = `🎱 DESKTOP POOL · potted ${potted}/${total} · shots ${shots}` + (extra ? " · " + extra : "");
  }

  function set(v) {
    if (v === on) return;
    on = v; settings.pool = v;
    document.body.classList.toggle("pool", v);
    cv.style.display = v ? "block" : "none";
    if (v) { rack(); showToast("🎱 Desktop Pool: drag anywhere to aim, release to shoot"); burst(innerWidth / 2, innerHeight / 2, [94, 231, 255], 12, 700, .6); }
    else { for (const s of icons.values()) { s.potted = false; s.poolScale = 1; s.el.style.opacity = 1; s.vx = s.vy = 0; s.rot = 0; } showToast("Back to the flow"); }
  }
  window.FlowPool = { set, get on() { return on; } };

  // triple-click empty space toggles pool
  let clicks = [];
  document.querySelector("canvas").addEventListener("mousedown", ev => {
    if (ev.button !== 0) return;
    const now = performance.now(); clicks = clicks.filter(t => now - t < 650); clicks.push(now);
    if (clicks.length >= 3) {
      clicks = [];
      if (on) set(false);
      else if (window.FlowBlocks && window.FlowBlocks.on) window.FlowBlocks.set(false);
      else if (window.FlowGames) window.FlowGames.choose();
      else set(true);
    }
  });
  hud.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.p === "exit") set(false); else { rack(); showToast("Re-racked"); }
  });

  // aiming: drag anywhere (slingshot), release to shoot
  addEventListener("mousedown", ev => {
    if (!on || ev.button !== 0 || ev.target.closest("#pool-hud")) return;
    if (cue.potted) return;
    aim = { x: ev.clientX, y: ev.clientY, cx: ev.clientX, cy: ev.clientY };
  }, true);
  addEventListener("mousemove", ev => { if (aim) { aim.cx = ev.clientX; aim.cy = ev.clientY; } });
  addEventListener("mouseup", () => {
    if (!aim) return;
    const dx = aim.x - aim.cx, dy = aim.y - aim.cy, d = Math.hypot(dx, dy);
    aim = null;
    if (d < 10) return;
    const power = Math.min(d, 320) / 320 * 2900;
    cue.vx = dx / d * power; cue.vy = dy / d * power; shots++; stat();
    for (let i = 0; i < 5; i++) fluidSplat(cue.px - dx / d * i * 18, cue.py - dy / d * i * 18, cue.vx * .4, cue.vy * .4, [200, 240, 255], .35);
  });

  // ------------------------------------------------------------------ physics
  function step(dt) {
    const t = table(), r = R(), all = [...balls.filter(b => !b.potted), ...(cue.potted ? [] : [cue])];
    for (const b of all) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0) {
        const ns = Math.max(0, sp * Math.exp(-.75 * dt) - 55 * dt);
        if (ns < 6) { b.vx = b.vy = 0; } else { b.vx *= ns / sp; b.vy *= ns / sp; }
      }
      b.px += b.vx * dt; b.py += b.vy * dt;
      // cushions (with gaps at pockets)
      const nearPocket = pockets().some(([x, y]) => Math.hypot(b.px - x, b.py - y) < POCKET_R() * 1.6);
      if (!nearPocket) {
        if (b.px < t.x0 + r) { b.px = t.x0 + r; b.vx = Math.abs(b.vx) * .82; }
        if (b.px > t.x1 - r) { b.px = t.x1 - r; b.vx = -Math.abs(b.vx) * .82; }
        if (b.py < t.y0 + r) { b.py = t.y0 + r; b.vy = Math.abs(b.vy) * .82; }
        if (b.py > t.y1 - r) { b.py = t.y1 - r; b.vy = -Math.abs(b.vy) * .82; }
      }
      b.px = Math.max(t.x0 - r, Math.min(t.x1 + r, b.px)); b.py = Math.max(t.y0 - r, Math.min(t.y1 + r, b.py));
    }
    // ball-ball
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.px - a.px, dy = b.py - a.py, d2 = dx * dx + dy * dy, min = r * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (min - d) / 2;
      a.px -= nx * ov; a.py -= ny * ov; b.px += nx * ov; b.py += ny * ov;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        const imp = rel * .96;
        a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
        if (rel > 250) fluidSplat((a.px + b.px) / 2, (a.py + b.py) / 2, nx * rel * .3, ny * rel * .3, b.rgb || [255, 255, 255], Math.min(.5, rel / 3000));
      }
    }
    // pockets
    for (const b of all) {
      for (const [x, y] of pockets()) {
        if (Math.hypot(b.px - x, b.py - y) < POCKET_R()) { sink(b, x, y); break; }
      }
    }
  }
  function sink(b, x, y) {
    b.potted = true; b.sinkT = 0; b.sx = x; b.sy = y;
    if (b === cue) { stat("scratch!"); showToast("Scratch! Cue ball comes back when the table settles"); burst(x, y, [255, 255, 255], 8, 500, .5); return; }
    potted++; stat();
    burst(x, y, b.rgb, 12, 700, .9);
    showToast(`🎱 ${b.entry ? b.entry.name : "ball"} potted`);
    if (potted === total) { clearT = 3; showToast(`TABLE CLEARED in ${shots} shots! Re-racking…`); for (let i = 0; i < 6; i++) setTimeout(() => burst(Math.random() * innerWidth, Math.random() * innerHeight * .8, [255, 210, 60], 10, 800, .8), i * 250); }
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    if (!on) return;
    for (let i = 0; i < 4; i++) step(dt / 4);
    const r = R();
    let moving = false;
    for (const b of balls) {
      if (b.potted) {
        b.sinkT = Math.min(1, (b.sinkT || 0) + dt * 3);
        b.px += (b.sx - b.px) * .2; b.py += (b.sy - b.py) * .2; b.poolScale = 1 - b.sinkT; b.el.style.opacity = 1 - b.sinkT;
      } else {
        b.rot += Math.hypot(b.vx, b.vy) * dt / r * 57.3 * Math.sign(b.vx || 1);
        if (b.vx || b.vy) moving = true;
      }
      b.x = b.px - 48; b.y = b.py - r;
    }
    if (cue.vx || cue.vy) moving = true;
    if (cue.potted && !moving) { const t = table(); cue.potted = false; cue.vx = cue.vy = 0; cue.px = t.x0 + (t.x1 - t.x0) * .22; cue.py = (t.y0 + t.y1) / 2; stat(); }
    if (clearT > 0) { clearT -= dt; if (clearT <= 0) rack(); }
    if (Math.hypot(cue.vx, cue.vy) > 160 && Math.random() < .5) fluidSplat(cue.px, cue.py, cue.vx * .3, cue.vy * .3, [210, 240, 255], .12);
    draw();
  }

  function draw() {
    const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const t = table(), r = R();
    // rails
    ctx.save(); ctx.strokeStyle = "rgba(94,231,255,.35)"; ctx.lineWidth = 3; ctx.shadowColor = "#5ee7ff"; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.roundRect(t.x0, t.y0, t.x1 - t.x0, t.y1 - t.y0, 18); ctx.stroke(); ctx.restore();
    // pockets
    for (const [x, y] of pockets()) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, POCKET_R() * 1.25);
      g.addColorStop(0, "rgba(0,0,0,.95)"); g.addColorStop(.75, "rgba(0,0,0,.85)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, POCKET_R() * 1.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,210,60,.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, POCKET_R(), 0, TAU); ctx.stroke();
    }
    // aim guide + cue stick
    if (aim && !cue.potted) {
      const dx = aim.x - aim.cx, dy = aim.y - aim.cy, d = Math.hypot(dx, dy);
      if (d > 10) {
        const ux = dx / d, uy = dy / d, pow = Math.min(d, 320) / 320;
        ctx.save(); ctx.setLineDash([8, 10]); ctx.strokeStyle = `rgba(255,255,255,${.35 + pow * .4})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cue.px, cue.py); ctx.lineTo(cue.px + ux * (300 + pow * 500), cue.py + uy * (300 + pow * 500)); ctx.stroke(); ctx.restore();
        const back = r + 10 + pow * 80, len = 340;
        ctx.save(); ctx.lineCap = "round";
        const sx = cue.px - ux * back, sy = cue.py - uy * back, ex = sx - ux * len, ey = sy - uy * len;
        const grad = ctx.createLinearGradient(sx, sy, ex, ey); grad.addColorStop(0, "#f4e3c1"); grad.addColorStop(.08, "#2a1a0e"); grad.addColorStop(1, "#7a4a22");
        ctx.strokeStyle = grad; ctx.lineWidth = 9; ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.restore();
        ctx.fillStyle = `hsl(${120 - pow * 120},90%,60%)`; ctx.fillRect(cue.px - 30, cue.py + r + 10, 60 * pow, 5);
      }
    }
    // cue ball
    if (!cue.potted) {
      ctx.save();
      const g = ctx.createRadialGradient(cue.px - r * .35, cue.py - r * .4, r * .1, cue.px, cue.py, r);
      g.addColorStop(0, "#ffffff"); g.addColorStop(.6, "#dfe8f0"); g.addColorStop(1, "#8a99a8");
      ctx.shadowColor = "rgba(94,231,255,.8)"; ctx.shadowBlur = 18; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cue.px, cue.py, r, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  requestAnimationFrame(frame);
})();
