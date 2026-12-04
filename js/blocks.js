// Icon Drop: a falling-blocks game where every block is one of your desktop icons.
// Triple-click empty space -> pick Icon Drop (or Pool). Mouse: move left/right to steer, click to rotate,
// hold the button to hard-drop. Keys (if the wallpaper has focus): arrows, Space, C to hold.
(function () {
  "use strict";
  const FD = window.FlowDesktop;
  if (!FD) return;
  const { icons, settings, burst, fluidSplat, showToast } = FD;
  const COLS = 10, ROWS = 20;
  const SHAPES = { // original colours are taken from the icons, not a fixed palette
    I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  };
  const KINDS = Object.keys(SHAPES);

  // ------------------------------------------------------------------ DOM
  const cv = document.createElement("canvas");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:4;display:none;pointer-events:none";
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  const hud = document.createElement("div");
  hud.id = "blocks-hud";
  hud.innerHTML = `<span id="blocks-stat">ICON DROP</span><button data-b="restart" title="New game">↺</button><button data-b="exit" title="Exit">✕</button>`;
  const chooser = document.createElement("div");
  chooser.id = "game-chooser";
  chooser.innerHTML = `<b>PLAY WITH YOUR ICONS</b><button data-g="pool">🎱 Desktop Pool</button><button data-g="blocks">🧱 Icon Drop</button><button data-g="close">✕</button>`;
  document.body.append(hud, chooser);
  const st = document.createElement("style");
  st.textContent = `
    #blocks-hud, #game-chooser { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 7; display: none; align-items: center; gap: 8px;
      padding: 6px 8px 6px 16px; border-radius: 999px; background: rgba(10,12,20,.6); backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,.15); font: 600 14px "Segoe UI", sans-serif; color: #fff; letter-spacing: .5px; }
    #blocks-hud button, #game-chooser button { height: 30px; min-width: 30px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.2);
      background: rgba(255,255,255,.08); color: #fff; font: 600 14px "Segoe UI", sans-serif; cursor: pointer; }
    #blocks-hud button:hover, #game-chooser button:hover { background: rgba(94,231,255,.35); }
    #blocks-hud button[data-b=exit]:hover, #game-chooser button[data-g=close]:hover { background: #e81123; }
    #game-chooser { top: 40%; padding: 10px 10px 10px 18px; }
    #game-chooser b { font-weight: 700; letter-spacing: 1.5px; opacity: .8; margin-right: 6px; }
    #game-chooser.show, body.blocks #blocks-hud { display: flex; }
    body.blocks .ficon { visibility: hidden; }
  `;
  document.head.appendChild(st);

  // ------------------------------------------------------------------ state
  let on = false, grid, cur, next, held, canHold, score, lines, level, dropT, over, clearing = [], clearT = 0, mouseCol = null;
  const pal = () => [...icons.values()].filter(s => s.home);
  function pick() {
    const list = pal(), s = list[Math.floor(Math.random() * list.length)];
    return { kind: KINDS[Math.floor(Math.random() * KINDS.length)], icon: s ? s.el.querySelector("img") : null, rgb: (s && s.rgb) || [120, 180, 255] };
  }
  function spawn(p) {
    cur = { ...p, cells: SHAPES[p.kind].map(c => [...c]), x: 3, y: -1 };
    if (collides(cur.cells, cur.x, cur.y + 1)) { gameOver(); }
  }
  function newGame() {
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    score = 0; lines = 0; level = 1; dropT = 0; over = false; held = null; canHold = true; clearing = [];
    next = pick(); spawn(pick()); stat();
  }
  function stat(extra) {
    document.getElementById("blocks-stat").textContent = `🧱 ICON DROP · score ${score} · lines ${lines} · level ${level}` + (extra ? " · " + extra : "");
  }
  function collides(cells, x, y) {
    return cells.some(([cx, cy]) => { const gx = x + cx, gy = y + cy; return gx < 0 || gx >= COLS || gy >= ROWS || (gy >= 0 && grid[gy][gx]); });
  }
  function rotate() {
    if (!cur || over || cur.kind === "O") return;
    const size = cur.kind === "I" ? 4 : 3;
    const r = cur.cells.map(([x, y]) => [size - 1 - y, x]);
    for (const k of [0, -1, 1, -2, 2]) if (!collides(r, cur.x + k, cur.y)) { cur.cells = r; cur.x += k; return; }
  }
  function move(dx) { if (cur && !over && !collides(cur.cells, cur.x + dx, cur.y)) cur.x += dx; }
  function lock() {
    for (const [cx, cy] of cur.cells) { const gy = cur.y + cy; if (gy < 0) { gameOver(); return; } grid[gy][cur.x + cx] = { icon: cur.icon, rgb: cur.rgb }; }
    const full = []; grid.forEach((row, y) => { if (row.every(Boolean)) full.push(y); });
    if (full.length) { clearing = full; clearT = .35; splashRows(full); }
    else { spawn(next); next = pick(); }
    canHold = true;
  }
  function splashRows(rows) {
    const L = layout();
    for (const y of rows) for (let x = 0; x < COLS; x += 2) {
      const c = grid[y][x]; const px = L.x0 + (x + .5) * L.c, py = L.y0 + (y + .5) * L.c;
      fluidSplat(px, py, (Math.random() - .5) * 600, -300 - Math.random() * 300, c ? c.rgb : [255, 255, 255], .35);
    }
    const pts = [0, 100, 300, 500, 800][rows.length];
    score += pts * level; lines += rows.length; level = 1 + Math.floor(lines / 10); stat(rows.length === 4 ? "QUAD DROP!" : "");
    if (rows.length === 4) showToast("🧱 QUAD DROP!");
  }
  function hardDrop() {
    if (!cur || over) return;
    let n = 0; while (!collides(cur.cells, cur.x, cur.y + 1)) { cur.y++; n++; }
    score += n * 2; const L = layout();
    fluidSplat(L.x0 + (cur.x + 1.5) * L.c, L.y0 + (cur.y + 1) * L.c, 0, 400, cur.rgb, .25);
    lock(); stat();
  }
  function hold() {
    if (!cur || over || !canHold) return;
    const h = { kind: cur.kind, icon: cur.icon, rgb: cur.rgb };
    if (held) spawn(held); else { spawn(next); next = pick(); }
    held = h; canHold = false;
  }
  function gameOver() {
    over = true; stat("GAME OVER · click ↺");
    showToast(`Icon Drop over: ${score} points, ${lines} lines`);
    burst(innerWidth / 2, innerHeight / 2, [255, 80, 90], 12, 700, .6);
  }

  // ------------------------------------------------------------------ on / off
  function set(v) {
    if (v === on) return;
    if (v && window.FlowPool && window.FlowPool.on) window.FlowPool.set(false);
    on = v; settings.pool = v; // freezes the normal icon flow + dragging while we play
    document.body.classList.toggle("blocks", v);
    cv.style.display = v ? "block" : "none";
    cv.style.pointerEvents = v ? "auto" : "none";
    if (v) { newGame(); showToast("🧱 Icon Drop: steer with the mouse, click to rotate, hold to drop"); }
    else showToast("Back to the flow");
  }
  window.FlowBlocks = { set, get on() { return on; } };
  window.FlowGames = {
    choose() { chooser.classList.add("show"); clearTimeout(chooser.t); chooser.t = setTimeout(() => chooser.classList.remove("show"), 8000); },
  };
  chooser.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    chooser.classList.remove("show");
    if (b.dataset.g === "pool" && window.FlowPool) window.FlowPool.set(true);
    if (b.dataset.g === "blocks") set(true);
  });
  hud.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.b === "exit") set(false); else newGame();
  });

  // ------------------------------------------------------------------ input
  let downAt = 0, holdTimer = null, dropped = false;
  cv.addEventListener("mousedown", ev => {
    if (!on || ev.button !== 0) return;
    downAt = performance.now(); dropped = false;
    holdTimer = setTimeout(() => { dropped = true; hardDrop(); }, 320);
  });
  addEventListener("mouseup", () => {
    if (!on || !downAt) return;
    clearTimeout(holdTimer); downAt = 0;
    if (!dropped) rotate();
  });
  cv.addEventListener("mousemove", ev => {
    if (!on) return;
    const L = layout(); mouseCol = Math.floor((ev.clientX - L.x0) / L.c);
  });
  cv.addEventListener("wheel", ev => { if (on && ev.deltaY > 0 && cur && !collides(cur.cells, cur.x, cur.y + 1)) { cur.y++; score++; } }, { passive: true });
  addEventListener("keydown", ev => {
    if (!on) return;
    const k = ev.key;
    if (k === "ArrowLeft") move(-1); else if (k === "ArrowRight") move(1);
    else if (k === "ArrowUp" || k === "x" || k === "z") rotate();
    else if (k === "ArrowDown") { if (cur && !collides(cur.cells, cur.x, cur.y + 1)) { cur.y++; score++; } }
    else if (k === " ") hardDrop(); else if (k === "c") hold(); else if (k === "Escape") set(false);
    else return;
    mouseCol = null; ev.preventDefault();
  });

  // ------------------------------------------------------------------ loop
  function layout() {
    const c = Math.floor(Math.min((innerHeight - 150) / ROWS, (innerWidth * .5) / COLS));
    return { c, x0: Math.round(innerWidth / 2 - COLS * c / 2), y0: 70 };
  }
  let last = performance.now(), steerT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (!on) return;
    if (!over) {
      if (clearT > 0) {
        clearT -= dt;
        if (clearT <= 0) { grid = grid.filter((_, y) => !clearing.includes(y)); while (grid.length < ROWS) grid.unshift(Array(COLS).fill(null)); clearing = []; spawn(next); next = pick(); }
      } else if (cur) {
        steerT -= dt;
        if (mouseCol !== null && steerT <= 0) { const target = mouseCol - 1; if (target < cur.x) move(-1); else if (target > cur.x) move(1); steerT = .06; }
        dropT += dt;
        const speed = Math.max(.06, .8 * Math.pow(.85, level - 1));
        if (dropT > speed) { dropT = 0; if (collides(cur.cells, cur.x, cur.y + 1)) lock(); else cur.y++; }
      }
    }
    draw(t);
  }
  function cell(x, y, c, L, alpha, ghost) {
    const px = L.x0 + x * L.c, py = L.y0 + y * L.c, s = L.c - 3;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = ghost ? "rgba(255,255,255,.05)" : `rgba(${c.rgb[0]},${c.rgb[1]},${c.rgb[2]},.28)`;
    ctx.strokeStyle = `rgba(${c.rgb[0]},${c.rgb[1]},${c.rgb[2]},${ghost ? .35 : .9})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(px + 1.5, py + 1.5, s, s, 7); ctx.fill(); ctx.stroke();
    if (!ghost && c.icon && c.icon.complete && c.icon.naturalWidth) ctx.drawImage(c.icon, px + 1.5 + s * .14, py + 1.5 + s * .14, s * .72, s * .72);
    ctx.restore();
  }
  function draw(t) {
    const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const L = layout();
    // well
    ctx.save(); ctx.fillStyle = "rgba(5,8,14,.55)"; ctx.strokeStyle = "rgba(94,231,255,.45)"; ctx.lineWidth = 2; ctx.shadowColor = "#5ee7ff"; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.roundRect(L.x0 - 8, L.y0 - 8, COLS * L.c + 16, ROWS * L.c + 16, 14); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.04)"; ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(L.x0 + x * L.c, L.y0); ctx.lineTo(L.x0 + x * L.c, L.y0 + ROWS * L.c); ctx.stroke(); }
    // settled
    grid.forEach((row, y) => row.forEach((c, x) => { if (c) cell(x, y, c, L, clearing.includes(y) ? .4 + .6 * Math.abs(Math.sin(t / 40)) : 1); }));
    // ghost + current
    if (cur && !over && clearT <= 0) {
      let gy = cur.y; while (!collides(cur.cells, cur.x, gy + 1)) gy++;
      for (const [cx, cy] of cur.cells) if (gy + cy >= 0) cell(cur.x + cx, gy + cy, cur, L, 1, true);
      for (const [cx, cy] of cur.cells) if (cur.y + cy >= 0) cell(cur.x + cx, cur.y + cy, cur, L, 1);
    }
    // next / hold previews
    const side = (label, p, px) => {
      ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = "600 13px Segoe UI, sans-serif"; ctx.fillText(label, px, L.y0 + 12);
      if (!p) return; const mini = { ...L, c: Math.round(L.c * .7), x0: px, y0: L.y0 + 24 };
      for (const [cx, cy] of SHAPES[p.kind]) cell(cx, cy, p, mini, .95);
    };
    side("NEXT", next, L.x0 + COLS * L.c + 30);
    side("HOLD (C)", held, L.x0 - 30 - Math.round(L.c * .7) * 4);
  }
  requestAnimationFrame(frame);
})();
