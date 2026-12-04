// Roadside billboards for The Hill.
// They sit on the actual terrain (the hill shader's height function is mirrored here on the CPU),
// ride toward you with it, and show your desktop items, what's playing, and silly ads.
// Double-click a desktop-item billboard to open it (uses the Fluid Desktop launcher helper).
(function () {
  "use strict";
  const opts = { enabled: true, count: 6, nowPlaying: true, ads: true };

  // ------------------------------------------------------------------ terrain height (port of the GLSL)
  const mod289 = x => x - Math.floor(x / 289) * 289;
  const permute = x => mod289((x * 34 + 1) * x);
  const tis = r => 1.79284291400159 - 0.85373472095314 * r;
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const fract = x => x - Math.floor(x);
  const mix = (a, b, t) => a + (b - a) * t;
  function cnoise(px, py, pz) {
    let i0x = Math.floor(px), i0y = Math.floor(py), i0z = Math.floor(pz);
    let i1x = mod289(i0x + 1), i1y = mod289(i0y + 1), i1z = mod289(i0z + 1);
    i0x = mod289(i0x); i0y = mod289(i0y); i0z = mod289(i0z);
    const f0x = fract(px), f0y = fract(py), f0z = fract(pz), f1x = f0x - 1, f1y = f0y - 1, f1z = f0z - 1;
    const ix = [i0x, i1x, i0x, i1x], iy = [i0y, i0y, i1y, i1y];
    const ixy = ix.map((v, k) => permute(permute(v) + iy[k]));
    const grads = iz => {
      const gx = [], gy = [], gz = [];
      for (let k = 0; k < 4; k++) {
        const p = permute(ixy[k] + iz);
        let x = p / 7, y = fract(Math.floor(x) / 7) - 0.5; x = fract(x);
        const z = 0.5 - Math.abs(x) - Math.abs(y), s = z <= 0 ? 1 : 0;
        x -= s * ((x < 0 ? 0 : 1) - 0.5); y -= s * ((y < 0 ? 0 : 1) - 0.5);
        gx.push(x); gy.push(y); gz.push(z);
      }
      // order in GLSL: g000=.x g100=.y g010=.z g110=.w ; normalised with (000,010,100,110)
      const g = [0, 1, 2, 3].map(k => [gx[k], gy[k], gz[k]]);
      const dot = v => v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
      const n = [tis(dot(g[0])), tis(dot(g[2])), tis(dot(g[1])), tis(dot(g[3]))];
      g[0] = g[0].map(v => v * n[0]); g[2] = g[2].map(v => v * n[1]); g[1] = g[1].map(v => v * n[2]); g[3] = g[3].map(v => v * n[3]);
      return g;
    };
    const [g000, g100, g010, g110] = grads(i0z), [g001, g101, g011, g111] = grads(i1z);
    const d = (g, x, y, z) => g[0] * x + g[1] * y + g[2] * z;
    const n000 = d(g000, f0x, f0y, f0z), n100 = d(g100, f1x, f0y, f0z), n010 = d(g010, f0x, f1y, f0z), n110 = d(g110, f1x, f1y, f0z);
    const n001 = d(g001, f0x, f0y, f1z), n101 = d(g101, f1x, f0y, f1z), n011 = d(g011, f0x, f1y, f1z), n111 = d(g111, f1x, f1y, f1z);
    const fx = fade(f0x), fy = fade(f0y), fz = fade(f0z);
    const z0 = mix(n000, n001, fz), z1 = mix(n100, n101, fz), z2 = mix(n010, n011, fz), z3 = mix(n110, n111, fz);
    return 2.2 * mix(mix(z0, z2, fy), mix(z1, z3, fy), fx);
  }
  function heightAt(x, z, t) {
    const s1 = Math.sin((x / 128) * Math.PI / 2), nz = z - t * 30;
    return cnoise(x * .08, 0, nz * .08) * s1 * 8 + cnoise(x * .06, 0, nz * .06) * s1 * 8
      + cnoise(x * .4, 0, nz * .4) * (Math.abs(s1) * 2 + .5) + s1 * s1 * 40;
  }

  // ------------------------------------------------------------------ content
  const desk = () => (window.FLUID_DESKTOP && window.FLUID_DESKTOP.icons) || [];
  const DESK_BASE = "http://127.0.0.1:47823/"; // served by the Fluid Desktop helper
  let track = null;
  const ADS = [
    ["RECYCLE BIN", "We take anything. No questions asked.", "#7fd6ff"],
    ["DESKTOP BRAWL", "Your icons have had enough of you.", "#ff5ad0"],
    ["FLUID DESKTOP", "Now in theatres. And on GitHub.", "#5ee7ff"],
    ["CTRL + Z", "For when life needs an undo.", "#ffd23b"],
    ["MORE RAM", "Download it today. (You can't.)", "#8dff8a"],
    ["THE HILL", "You are here. Probably.", "#ffffff"],
    ["404 MOTEL", "Rooms not found. Vacancy unknown.", "#ff8a5c"],
    ["SCREENS OFF", "Touch grass. Then come back.", "#b28bff"],
  ];
  const TAG = [
    "Open me. You know you want to.", "Trusted by one (1) user.", "As seen on your desktop.",
    "Click responsibly.", "Limited time offer: forever.", "Now with 0% bloat. Allegedly.", "Your next 4 hours, sorted.",
  ];
  function tagline(e) {
    if (e.kind === "folder") return "Everything you ever saved. Probably.";
    if (e.kind === "bin") return "Second chances, sometimes.";
    if (/\.txt$/i.test(e.name)) return "Plain text. Big feelings.";
    if (/diablo|d2|pd2|survivor/i.test(e.name)) return "Stay awhile and listen.";
    if (/league|riot/i.test(e.name)) return "One more game. Definitely the last.";
    return TAG[Math.abs([...e.name].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7)) % TAG.length];
  }
  let queue = [];
  function nextContent() {
    if (!queue.length) {
      const items = desk().map(e => ({ kind: "item", e })).sort(() => Math.random() - .5);
      const out = [];
      let ai = Math.floor(Math.random() * ADS.length);
      items.forEach((it, i) => {
        out.push(it);
        if (opts.ads && i % 3 === 2) out.push({ kind: "ad", ad: ADS[ai++ % ADS.length] });
        if (i % 5 === 4) out.push({ kind: "np" });
      });
      if (!out.length) ADS.forEach(a => out.push({ kind: "ad", ad: a }));
      queue = out;
    }
    let c = queue.shift();
    if (c.kind === "np" && !(opts.nowPlaying && track)) c = queue.shift() || { kind: "ad", ad: ADS[0] };
    return c;
  }

  // ------------------------------------------------------------------ billboard textures
  const TW = 1024, TH = 512;
  ["BB-Black:css/fonts/Roboto/Roboto-Black.ttf", "BB-Cond:css/fonts/Roboto/RobotoCondensed-Bold.ttf", "BB-Cinzel:css/fonts/Cinzel/Cinzel-Regular.otf"].forEach(s => {
    const [n, u] = s.split(":"); try { const f = new FontFace(n, `url(${u})`); f.load().then(ff => document.fonts.add(ff)); } catch (e) {}
  });
  function hexOrRgb(c) { return c.startsWith("#") ? c : `rgb(${c})`; }
  function fitText(g, text, max, size, family) {
    let s = size; g.font = `${s}px ${family}`;
    while (g.measureText(text).width > max && s > 28) { s -= 4; g.font = `${s}px ${family}`; }
    return s;
  }
  function wrap(g, text, x, y, max, lh) {
    const words = text.split(" "); let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > max && line) { g.fillText(line, x, y); y += lh; line = w; } else line = t; }
    if (line) g.fillText(line, x, y);
  }
  function paint(b) {
    const g = b.ctx, c = b.content;
    let accent = "#ffffff", title = "", sub = "", foot = "", img = null;
    if (c.kind === "item") { accent = hexOrRgb(c.e.color); title = c.e.name; sub = tagline(c.e); foot = "▶  DOUBLE-CLICK TO OPEN"; img = b.img; }
    else if (c.kind === "np") { accent = "#1ed760"; title = track ? track.Title : "Silence"; sub = track ? track.Artist : ""; foot = "♪  NOW PLAYING"; img = b.img; }
    else { [title, sub, accent] = c.ad; foot = "ADVERTISEMENT"; }
    b.accent = accent;
    g.clearRect(0, 0, TW, TH);
    g.save();
    g.fillStyle = "rgba(6,6,10,.9)"; g.beginPath(); g.roundRect(14, 30, TW - 28, TH - 44, 26); g.fill();
    g.shadowColor = accent; g.shadowBlur = 28; g.strokeStyle = accent; g.lineWidth = 7; g.stroke();
    g.restore();
    // marquee bulbs
    g.fillStyle = accent;
    for (let x = 50; x < TW - 30; x += 46) { g.beginPath(); g.arc(x, 16, 7, 0, Math.PI * 2); g.fill(); }
    let tx = 80;
    if (img && img.complete && img.naturalWidth) {
      g.save(); g.shadowColor = accent; g.shadowBlur = 40;
      g.drawImage(img, 70, 120, 280, 280); g.restore(); tx = 400;
    }
    const maxW = TW - tx - 60;
    g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
    fitText(g, title.toUpperCase(), maxW, 92, "BB-Black, Arial Black, sans-serif");
    g.fillText(title.toUpperCase(), tx, 220);
    g.font = "40px BB-Cinzel, Georgia, serif"; g.globalAlpha = .85; wrap(g, sub, tx, 290, maxW, 50); g.globalAlpha = 1;
    g.font = "30px BB-Cond, Arial Narrow, sans-serif"; g.fillStyle = accent; g.fillText(foot, tx, TH - 50);
    b.tex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ billboard objects
  const boards = [];
  const group = new THREE.Group();
  scene.add(group);
  const postMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false });
  function makeBoard() {
    const cvs = document.createElement("canvas"); cvs.width = TW; cvs.height = TH;
    const tex = new THREE.Texture(cvs); tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), mat);
    const pm = postMat.clone();
    const postL = new THREE.Mesh(new THREE.BoxGeometry(.35, 1, .35), pm), postR = postL.clone();
    const walk = new THREE.Mesh(new THREE.BoxGeometry(14, .25, 1.2), pm);
    const obj = new THREE.Group(); obj.add(panel, postL, postR, walk);
    group.add(obj);
    const b = { obj, panel, postL, postR, walk, mat, pm, ctx: cvs.getContext("2d"), tex, z: 0, x: 0, content: null, img: null, hover: 0 };
    panel.userData.board = b;
    return b;
  }
  function assign(b, z) {
    flip = -flip; b.side = flip;
    b.x = b.side * (16 + Math.random() * 14); b.z = z; b.content = nextContent(); b.img = null;
    const c = b.content;
    if (c.kind === "item" && window.FLUID_DESKTOP) {
      // served by the Fluid Desktop helper with CORS so WebGL may use it (file:// images taint textures)
      b.img = new Image(); b.img.crossOrigin = "anonymous"; b.img.onload = () => paint(b);
      b.img.src = `http://127.0.0.1:${window.FLUID_DESKTOP.port}/icon/${c.e.id}.png`;
    }
    if (c.kind === "np" && track && track.Thumbnail) { b.img = new Image(); b.img.onload = () => paint(b); b.img.src = (track.Thumbnail.startsWith("data:") ? "" : "data:image/png;base64,") + track.Thumbnail; }
    paint(b);
  }
  let flip = 1;
  const Z_FAR = -95, Z_NEAR = 105;
  function rebuild() {
    while (boards.length > opts.count) { const b = boards.pop(); group.remove(b.obj); }
    while (boards.length < opts.count) boards.push(makeBoard());
    const span = Z_NEAR - Z_FAR;
    boards.forEach((b, i) => assign(b, Z_FAR + span * (i / opts.count) + Math.random() * 6));
  }

  let lastT = null;
  function update() {
    requestAnimationFrame(update);
    // The Hill's init() (run when Lively applies the saved background colour) empties the scene: re-attach.
    if (group.parent !== scene) scene.add(group);
    group.visible = opts.enabled;
    if (!opts.enabled || typeof plane === "undefined") return;
    const t = plane.uniforms.time.value;
    const dt = lastT === null ? 0 : t - lastT; lastT = t;
    for (const b of boards) {
      b.z += dt * 30;
      if (b.z > Z_NEAR) assign(b, Z_FAR + (b.z - Z_NEAR));
      const h = heightAt(b.x, b.z, t);
      const fadeIn = Math.min(1, (b.z - Z_FAR) / 25), fadeOut = Math.min(1, (Z_NEAR - b.z) / 30);
      const a = Math.max(0, Math.min(fadeIn, fadeOut));
      const postH = 7;
      b.obj.position.set(b.x, h, b.z);
      b.obj.rotation.y = -b.side * .32;
      b.panel.position.y = postH + 4; b.walk.position.set(0, postH - .1, .3);
      for (const [p, ox] of [[b.postL, -5], [b.postR, 5]]) { p.scale.y = postH + 1; p.position.set(ox, (postH + 1) / 2 - 1, 0); }
      b.hover = Math.max(0, b.hover - .05);
      b.mat.opacity = a * (.88 + b.hover * .12); b.pm.opacity = a * .45;
      b.panel.scale.setScalar(1 + b.hover * .06);
    }
  }

  // ------------------------------------------------------------------ interaction
  const ray = new THREE.Raycaster(), mv = new THREE.Vector2();
  function pick(ev) {
    mv.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mv, camera);
    const hit = ray.intersectObjects(boards.map(b => b.panel))[0];
    return hit && hit.object.userData.board;
  }
  addEventListener("mousemove", ev => { if (!opts.enabled) return; const b = pick(ev); if (b) b.hover = 1; });
  let lastDown = 0, lastBoard = null;
  addEventListener("mousedown", ev => {
    if (!opts.enabled || ev.button !== 0) return;
    const b = pick(ev), now = performance.now();
    if (b && b === lastBoard && now - lastDown < 450) { open(b); lastDown = 0; return; }
    lastDown = now; lastBoard = b;
  });
  function open(b) {
    const c = b.content, d = window.FLUID_DESKTOP;
    if (c.kind !== "item" || !d) return;
    b.hover = 1;
    fetch(`http://127.0.0.1:${d.port}/launch?id=${encodeURIComponent(c.e.id)}&t=${d.token}`, { cache: "no-store" }).catch(() => {});
  }

  // ------------------------------------------------------------------ Lively hooks
  window.livelyCurrentTrack = function (data) {
    try { track = data ? JSON.parse(data) : null; } catch (e) { track = null; }
    for (const b of boards) if (b.content && b.content.kind === "np") assign(b, b.z);
  };
  const prev = window.livelyPropertyListener;
  window.livelyPropertyListener = function (name, val) {
    switch (name) {
      case "billboards": opts.enabled = val; return;
      case "billboardCount": opts.count = val; rebuild(); return;
      case "billboardNowPlaying": opts.nowPlaying = val; return;
      case "billboardAds": opts.ads = val; queue = []; return;
    }
    if (prev) prev(name, val);
  };
  // keep the desktop list fresh
  setInterval(() => {
    const s = document.createElement("script"); s.src = DESK_BASE + "icons.js?v=" + Date.now();
    s.onload = s.onerror = () => s.remove(); document.head.appendChild(s);
  }, 30000);

  rebuild();
  update();
})();
