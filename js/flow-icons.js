// Fluid Desktop: desktop icons that live inside the fluid.
// - Every splat (mouse, audio, random) becomes a decaying "current" that pushes icons.
// - Moving icons leave a coloured wake in the fluid.
// - Drag & throw icons; they bump each other and drift home.
// - Double-click launches (via the local launcher helper), with a burst in the icon's colour.
(function () {
  "use strict";

  const CELL_W = 104, CELL_H = 112, MARGIN_X = 14, MARGIN_Y = 12;
  const settings = { enabled: true, flow: 1.0, size: 64, labels: true };
  const layer = document.createElement("div");
  layer.id = "flow-layer";
  document.body.appendChild(layer);

  const style = document.createElement("style");
  style.textContent = `
    #flow-layer { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
    .ficon { position: absolute; left: 0; top: 0; width: 96px; pointer-events: auto; cursor: default;
             display: flex; flex-direction: column; align-items: center; will-change: transform; }
    .ficon .orb { position: relative; width: var(--sz); height: var(--sz); display: grid; place-items: center; }
    .ficon .orb::before { content: ""; position: absolute; inset: -14px; border-radius: 50%;
             background: radial-gradient(circle, rgba(var(--c), .38) 0%, rgba(var(--c), .10) 45%, transparent 70%);
             opacity: var(--glow, .35); transition: opacity .25s; }
    .ficon img { width: var(--sz); height: var(--sz); position: relative; -webkit-user-drag: none;
             filter: drop-shadow(0 4px 10px rgba(0,0,0,.65)); transition: filter .25s; }
    .ficon span { margin-top: 4px; max-width: 96px; font: 500 12px "Segoe UI Variable Text", "Segoe UI", sans-serif;
             color: #fff; text-align: center; line-height: 15px; text-shadow: 0 1px 3px #000, 0 0 8px rgba(0,0,0,.9);
             overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; }
    .ficon:hover { --glow: 1; }
    .ficon:hover img { filter: drop-shadow(0 0 14px rgba(var(--c), .95)) drop-shadow(0 4px 10px rgba(0,0,0,.6)); }
    .ficon.launching img { animation: launch .6s ease-out; }
    @keyframes launch { 0% { transform: scale(1); } 30% { transform: scale(.7); } 70% { transform: scale(1.35); } 100% { transform: scale(1); } }
    body.no-labels .ficon span { display: none; }
    #flow-toast { position: fixed; left: 50%; bottom: 60px; transform: translateX(-50%); z-index: 6; pointer-events: none;
             font: 600 14px "Segoe UI", sans-serif; color: #fff; padding: 8px 16px; border-radius: 999px;
             background: rgba(20,20,30,.6); backdrop-filter: blur(8px); opacity: 0; transition: opacity .4s; }
  `;
  document.head.appendChild(style);
  const toast = document.createElement("div");
  toast.id = "flow-toast";
  document.body.appendChild(toast);
  let toastTimer;
  function showToast(msg) {
    toast.textContent = msg; toast.style.opacity = 1;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast.style.opacity = 0), 2500);
  }

  // ---------------------------------------------------------------- fluid coupling
  const currents = []; // {x, y (px), vx, vy (px/s), life, r}
  const rawSplat = window.splat;
  let internal = false;
  window.splat = function (x, y, dx, dy, color) {
    rawSplat(x, y, dx, dy, color);
    if (internal || !settings.enabled) return;
    const W = innerWidth, H = innerHeight;
    const mag = Math.hypot(dx, dy);
    if (mag < 1) return;
    const k = Math.min(mag, 900) / mag;
    currents.push({ x: x * W, y: (1 - y) * H, vx: dx * k * 0.9, vy: -dy * k * 0.9, life: 1, r: 140 });
    if (currents.length > 120) currents.shift();
  };
  function fluidSplat(px, py, vx, vy, rgb, gain) {
    internal = true;
    try {
      rawSplat(px / innerWidth, 1 - py / innerHeight, vx, -vy,
        { r: rgb[0] / 255 * gain, g: rgb[1] / 255 * gain, b: rgb[2] / 255 * gain });
    } finally { internal = false; }
  }
  function burst(px, py, rgb, n, speed, gain) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      fluidSplat(px + Math.cos(a) * 20, py + Math.sin(a) * 20, Math.cos(a) * speed, Math.sin(a) * speed, rgb, gain);
    }
    currents.push({ x: px, y: py, vx: 0, vy: 0, life: 1, r: 260, radial: speed * 0.9 });
  }

  // ---------------------------------------------------------------- icons
  let data = window.FLUID_DESKTOP || { icons: [] };
  const icons = new Map(); // id -> state

  function homeFor(index, total, entry) {
    const rows = Math.max(1, Math.floor((innerHeight - 60 - MARGIN_Y) / CELL_H));
    if (entry.kind === "bin") return { x: innerWidth - CELL_W - MARGIN_X + 4, y: innerHeight - 60 - CELL_H };
    const col = Math.floor(index / rows), row = index % rows;
    return { x: MARGIN_X + col * CELL_W, y: MARGIN_Y + row * CELL_H };
  }

  function build() {
    const list = data.icons.filter(e => e.kind !== "bin");
    const bin = data.icons.find(e => e.kind === "bin");
    const ordered = bin ? [...list, bin] : list;
    const seen = new Set();
    ordered.forEach((e, i) => {
      seen.add(e.id);
      let s = icons.get(e.id);
      const home = homeFor(i, ordered.length, e);
      if (!s) {
        const el = document.createElement("div");
        el.className = "ficon";
        el.innerHTML = `<div class="orb"><img draggable="false"></div><span></span>`;
        layer.appendChild(el);
        s = { el, id: e.id, x: home.x, y: home.y - 40, vx: 0, vy: 0, rot: 0, vr: 0, phase: Math.random() * 1000,
              wakeT: 0, grabbed: false };
        icons.set(e.id, s);
        attachPointer(s);
        // pop in with a little splash
        setTimeout(() => burst(home.x + 48, home.y + 32, s.rgb || [120, 180, 255], 4, 260, 0.12), 300 + i * 90);
      }
      s.entry = e;
      s.rgb = e.color.split(",").map(Number);
      s.home = home;
      s.el.style.setProperty("--c", s.rgb.join(","));
      s.el.querySelector("img").src = e.img + "?v=" + (data.stamp || "");
      s.el.querySelector("span").textContent = e.name;
      s.el.title = e.name;
    });
    for (const [id, s] of icons) if (!seen.has(id)) { s.el.remove(); icons.delete(id); }
  }

  // ---------------------------------------------------------------- input
  let dragging = null;
  const DOUBLE_MS = 450;
  function attachPointer(s) {
    s.el.addEventListener("mousedown", ev => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const now = performance.now();
      if (s.lastDown && now - s.lastDown < DOUBLE_MS) { s.lastDown = 0; launch(s); return; }
      s.lastDown = now;
      if (settings.pool) return;
      dragging = { s, ox: ev.clientX - s.x, oy: ev.clientY - s.y, lx: ev.clientX, ly: ev.clientY, lt: now, moved: 0 };
      s.grabbed = true;
      fluidSplat(s.x + 48, s.y + 32, 0, -40, s.rgb, 0.25);
    });
  }
  addEventListener("mousemove", ev => {
    if (!dragging) return;
    const d = dragging, s = d.s, now = performance.now();
    const dt = Math.max(1, now - d.lt) / 1000;
    const nvx = (ev.clientX - d.lx) / dt, nvy = (ev.clientY - d.ly) / dt;
    s.vx = s.vx * 0.5 + nvx * 0.5; s.vy = s.vy * 0.5 + nvy * 0.5;
    d.moved += Math.hypot(ev.clientX - d.lx, ev.clientY - d.ly);
    d.lx = ev.clientX; d.ly = ev.clientY; d.lt = now;
    s.x = ev.clientX - d.ox; s.y = ev.clientY - d.oy;
  });
  addEventListener("mouseup", () => {
    if (!dragging) return;
    const s = dragging.s;
    s.grabbed = false;
    if (dragging.moved > 6) {
      const sp = Math.hypot(s.vx, s.vy), cap = 2600;
      if (sp > cap) { s.vx *= cap / sp; s.vy *= cap / sp; }
      s.vr = s.vx * 0.02;
      s.lastDown = 0;
    }
    dragging = null;
  });
  // Clicking empty fluid makes a splash
  document.querySelector("canvas").addEventListener("mousedown", ev => {
    if (ev.button !== 0 || settings.pool) return;
    const c = window.generateColor ? window.generateColor() : { r: .15, g: .1, b: .2 };
    burst(ev.clientX, ev.clientY, [c.r * 1700, c.g * 1700, c.b * 1700], 10, 420, 0.8);
  });

  let launcherOk = null;
  function launch(s) {
    s.el.classList.remove("launching"); void s.el.offsetWidth; s.el.classList.add("launching");
    burst(s.x + 48, s.y + 32, s.rgb, 12, 850, 0.9);
    const url = `http://127.0.0.1:${data.port}/launch?id=${encodeURIComponent(s.id)}&t=${data.token}`;
    fetch(url, { cache: "no-store" })
      .then(r => { launcherOk = r.ok; if (!r.ok) showToast("Couldn't open " + s.entry.name); })
      .catch(() => { launcherOk = false; showToast("Launcher helper isn't running"); });
  }

  // ---------------------------------------------------------------- physics
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const t = now / 1000;

    for (let i = currents.length - 1; i >= 0; i--) {
      const c = currents[i];
      c.x += c.vx * dt * 0.6; c.y += c.vy * dt * 0.6;   // currents travel downstream
      c.r += 90 * dt;                                    // and spread out
      c.life -= dt * 0.9;
      if (c.life <= 0) currents.splice(i, 1);
    }

    const arr = [...icons.values()];
    for (const s of arr) {
      if (!s.home) continue;
      const cx = s.x + 48, cy = s.y + 32;
      if (!s.grabbed && !settings.pool) {
        let ax = 0, ay = 0;
        if (settings.enabled) {
          for (const c of currents) {
            const dx = cx - c.x, dy = cy - c.y, d2 = dx * dx + dy * dy, r2 = c.r * c.r;
            if (d2 > r2 * 4) continue;
            const f = Math.exp(-d2 / r2) * c.life * settings.flow;
            ax += c.vx * f * 2.2; ay += c.vy * f * 2.2;
            if (c.radial) { const d = Math.sqrt(d2) + 1; ax += dx / d * c.radial * f * 2.5; ay += dy / d * c.radial * f * 2.5; }
          }
        }
        // idle float
        const p = s.phase;
        ax += Math.sin(t * 0.7 + p) * 6 * settings.flow;
        ay += Math.cos(t * 0.53 + p * 1.3) * 6 * settings.flow;
        // spring home, gentler when far so throws carry
        const hx = s.home.x - s.x, hy = s.home.y - s.y;
        ax += hx * 2.2; ay += hy * 2.2;
        // neighbour repulsion
        for (const o of arr) {
          if (o === s) continue;
          const dx = s.x - o.x, dy = s.y - o.y, d2 = dx * dx + dy * dy;
          if (d2 < 80 * 80 && d2 > 0.01) { const d = Math.sqrt(d2), push = (80 - d) * 22; ax += dx / d * push; ay += dy / d * push; }
        }
        s.vx += ax * dt; s.vy += ay * dt;
        const damp = Math.exp(-2.6 * dt);
        s.vx *= damp; s.vy *= damp;
        s.x += s.vx * dt; s.y += s.vy * dt;
        // walls
        const maxX = innerWidth - 96, maxY = innerHeight - 100;
        if (s.x < 0) { s.x = 0; s.vx = Math.abs(s.vx) * 0.6; }
        if (s.y < 0) { s.y = 0; s.vy = Math.abs(s.vy) * 0.6; }
        if (s.x > maxX) { s.x = maxX; s.vx = -Math.abs(s.vx) * 0.6; }
        if (s.y > maxY) { s.y = maxY; s.vy = -Math.abs(s.vy) * 0.6; }
      }
      // spin follows motion, settles upright
      if (!settings.pool) {
        s.vr += (s.vx * 0.004 - s.rot * 4) * dt * 6;
        s.vr *= Math.exp(-5 * dt);
        s.rot += s.vr * dt * 10;
        s.rot = Math.max(-35, Math.min(35, s.rot));
      }

      // wake: fast icons stir the fluid in their own colour
      const sp = Math.hypot(s.vx, s.vy);
      s.wakeT -= dt;
      if (settings.enabled && sp > 160 && s.wakeT <= 0) {
        s.wakeT = 0.045;
        fluidSplat(cx, cy, s.vx * 0.35, s.vy * 0.35, s.rgb, Math.min(0.6, sp / 2500));
      }
      const scale = (s.grabbed ? 1.15 : 1) * (s.poolScale ?? 1);
      s.el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) rotate(${s.rot.toFixed(2)}deg) scale(${scale})`;
    }
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- live refresh of the icon list
  function reloadData() {
    const sc = document.createElement("script");
    sc.src = "icons.js?v=" + Date.now();
    sc.onload = () => {
      sc.remove();
      const nd = window.FLUID_DESKTOP;
      if (nd && JSON.stringify(nd.icons) !== JSON.stringify(data.icons)) { data = nd; data.stamp = Date.now(); build(); }
    };
    sc.onerror = () => sc.remove();
    document.head.appendChild(sc);
  }
  setInterval(reloadData, 15000);
  addEventListener("resize", () => build());

  // ---------------------------------------------------------------- Lively properties
  const prevListener = window.livelyPropertyListener;
  window.livelyPropertyListener = function (name, val) {
    switch (name) {
      case "iconsEnabled": settings.enabled = val; layer.style.display = val ? "" : "none"; return;
      case "iconFlow": settings.flow = val / 50; return;
      case "iconSize": settings.size = val; document.documentElement.style.setProperty("--sz", val + "px"); return;
      case "iconLabels": document.body.classList.toggle("no-labels", !val); return;
      case "poolMode": if (window.FlowPool) window.FlowPool.set(val); return;
    }
    if (prevListener) prevListener(name, val);
  };

  document.documentElement.style.setProperty("--sz", settings.size + "px");
  window.FlowDesktop = { icons, settings, burst, fluidSplat, showToast, layer };
  build();
  requestAnimationFrame(tick);
})();
