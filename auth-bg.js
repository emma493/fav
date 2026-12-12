/* Endless, slow rain of real 3D crypto coins (three.js) falling behind the glass form.
   The coins are simulated as rigid bodies: gravity, air drag (terminal velocity), wind,
   aerodynamic flutter torque on the disc, angular momentum / gyroscopic spin, and
   coin-to-coin collisions with bounce + friction. Nothing is scripted: every sway,
   flip and nudge comes from the physics.
   Blur strength lives in css/auth.css (--glass-blur). Tweak everything in CONFIG below. */
(function () {
  var CONFIG = {
    count: 38,                    // coins on screen at 1280x720 (scales with screen area)
    minCount: 18, maxCount: 70,   // clamp for tiny / huge screens
    minSize: 0.55, maxSize: 1.55, // coin radius in 3D units (camera sees ~10 units tall)
    gravity: 2.6,                 // downward acceleration (units/s^2)
    fallSpeed: 0.50,              // terminal speed scale - lower = slower fall (bigger coins fall a bit faster)
    wind: 0.22,                   // strength of the gentle drifting air currents
    flutter: 1.3,                 // how strongly air turns a coin broadside (0 = never)
    tumble: 1.0,                  // initial flipping speed (rad/s)
    bounce: 0.42,                 // collision restitution (0 = dead, 1 = perfectly elastic)
    friction: 0.35,               // collision friction (makes touching coins spin each other)
    timeScale: 1                  // 1 = normal, 0.5 = half speed slow-mo
  };

  /* Every coin type: [face text, light, mid, dark]. Glyphs where a real symbol exists, tickers otherwise. */
  var TYPES = [
    ['₿', '#ffcf6b', '#f7931a', '#a85a00'],   // BTC
    ['Ξ', '#b9c6ff', '#627eea', '#2c3b9a'],   // ETH
    ['Ł', '#eef2f8', '#a9b4c6', '#5d6a80'],   // LTC
    ['Ð', '#fff0a6', '#e0b02a', '#8c6a00'],   // DOGE
    ['₮', '#7df2c6', '#26a17b', '#0d5e45'],   // USDT
    ['◎', '#e3a8ff', '#9945ff', '#2fd6b4'],   // SOL
    ['BNB',  '#ffe27a', '#f3ba2f', '#a07800'],
    ['✕', '#a8dcff', '#2b8fd9', '#12497a'],   // XRP
    ['₳', '#a8c6ff', '#3a6fe0', '#183a8a'],   // ADA
    ['DOT',  '#ff7ac8', '#e6007a', '#7a0043'],
    ['AVAX', '#ff9a9f', '#e84142', '#8a1618'],
    ['POL',  '#c4a2ff', '#8247e5', '#43217f'],
    ['LINK', '#9db8ff', '#2a5ada', '#12296b'],
    ['TRX',  '#ff8a8a', '#eb0029', '#7a0014'],
    ['TON',  '#9fdcff', '#0098ea', '#04507a'],
    ['XLM',  '#e6ecf2', '#8d99a8', '#3d4856'],
    ['XMR',  '#ffb27a', '#ff6600', '#8a3300'],
    ['ZEC',  '#ffe9a0', '#ecb244', '#8a6014'],
    ['DASH', '#9fd2ff', '#008de4', '#0a4a7a'],
    ['BCH',  '#9fe8a8', '#0ac18e', '#075c44'],
    ['ATOM', '#c9c6ff', '#5064fb', '#222a8a'],
    ['NEAR', '#d8fff0', '#4fd6a2', '#14604a'],
    ['ALGO', '#f0f0f0', '#9aa3ad', '#3a424b'],
    ['XTZ',  '#9bd0ff', '#2c7df7', '#133e86'],
    ['FIL',  '#8fe6ff', '#0090ff', '#064e8a'],
    ['APT',  '#e8fff6', '#2dd8a7', '#0e6a52'],
    ['SUI',  '#b5e2ff', '#4da2ff', '#1b4f8a'],
    ['ARB',  '#a6d8ff', '#28a0f0', '#124e7a'],
    ['OP',   '#ff9aa0', '#ff0420', '#8a0010'],
    ['UNI',  '#ffa6dc', '#ff007a', '#80003f'],
    ['AAVE', '#c0f0f5', '#2ebac6', '#7a4fb0'],
    ['MKR',  '#a6f0e0', '#1aab9b', '#0a5a50'],
    ['SHIB', '#ffc27a', '#ff8a00', '#a01818'],
    ['PEPE', '#b8f0a0', '#4c9a2a', '#1f4a10'],
    ['USDC', '#a6c8ff', '#2775ca', '#123a70'],
    ['DAI',  '#ffe9a6', '#f5ac37', '#8a5a10'],
    ['ETC',  '#a6f0b4', '#328332', '#12400f'],
    ['VET',  '#a6d9ff', '#15bdff', '#0a5e8a'],
    ['HBAR', '#d8d8d8', '#7e8794', '#2f353d'],
    ['ICP',  '#d2a6ff', '#8b3dff', '#3b1a85'],
    ['KAS',  '#b6fff0', '#49eacb', '#117a6a'],
    ['INJ',  '#a8f0ff', '#00b2dc', '#0a5870'],
    ['RNDR', '#ffb0b0', '#e8483a', '#7a1a12'],
    ['TAO',  '#f2f2f2', '#9aa0a6', '#2c2f33'],
    ['TIA',  '#d6b0ff', '#7b2bf9', '#341280'],
    ['WIF',  '#ffc9a6', '#c98a5c', '#5a3a1f'],
    ['BONK', '#ffd08a', '#f59e0b', '#8a4f00'],
    ['CRO',  '#9fb4ff', '#1a3dbf', '#0a1a60'],
    ['LEO',  '#ffd4a6', '#ff9a3d', '#8a4a10'],
    ['EOS',  '#e6e6e6', '#6b6f78', '#23252a'],
    ['NEO',  '#ccffa6', '#58bf00', '#2a5c00']
  ];

  var canvas = document.getElementById('coinBg');
  if (!canvas || !window.THREE) return;
  var THREE = window.THREE;

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { return; }                       // no WebGL: page still works, just without coins
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 4, 14);                // looks slightly down so flat coins still show their faces
  camera.lookAt(0, -0.2, 0);
  camera.updateMatrixWorld(true);

  /* ---------- lighting + a studio-style reflection map so the metal looks real ---------- */
  function makeEnv() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    var g = c.getContext('2d');
    var bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#6c7a96'); bg.addColorStop(.5, '#1b2230'); bg.addColorStop(1, '#0a0d14');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
    function box(x, y, w, h, col, blur) {
      g.save(); g.filter = 'blur(' + blur + 'px)'; g.fillStyle = col; g.fillRect(x, y, w, h); g.restore();
    }
    box(120, 60, 220, 120, '#ffffff', 14);
    box(620, 40, 300, 90, '#fff4dc', 14);
    box(420, 250, 120, 160, '#9ff3e3', 18);
    box(860, 230, 90, 180, '#ffd58a', 18);
    box(20, 280, 80, 140, '#b8c6ff', 18);
    var t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = THREE.sRGBEncoding;
    var pm = new THREE.PMREMGenerator(renderer);
    var env = pm.fromEquirectangular(t).texture;
    t.dispose(); pm.dispose();
    return env;
  }
  scene.environment = makeEnv();

  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  var key = new THREE.DirectionalLight(0xfff1d6, 1.6); key.position.set(-4, 6, 8); scene.add(key);
  var rim = new THREE.DirectionalLight(0x3fe0c6, 1.0);  rim.position.set(6, -3, 4); scene.add(rim);
  var warm = new THREE.PointLight(0xffb23d, 1.2, 40);   warm.position.set(5, 5, 6); scene.add(warm);

  /* ---------- coin face textures + materials (built lazily, one set per coin type) ---------- */
  var FONT = '"Segoe UI Symbol","Segoe UI","Inter","Arial","DejaVu Sans",sans-serif';
  var matCache = {};
  function materialsFor(idx) {
    if (matCache[idx]) return matCache[idx];
    var type = TYPES[idx], text = type[0], isGlyph = text.length === 1;
    var S = 384, c = document.createElement('canvas'), b = document.createElement('canvas');
    c.width = c.height = b.width = b.height = S;
    var g = c.getContext('2d'), h = b.getContext('2d'), m = S / 2;

    var grad = g.createRadialGradient(m * .8, m * .7, S * .05, m, m, m);
    grad.addColorStop(0, type[1]); grad.addColorStop(.6, type[2]); grad.addColorStop(1, type[3]);
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);

    [[.9, 6], [.8, 2.5]].forEach(function (r) {                       // engraved rings
      g.lineWidth = r[1]; g.strokeStyle = 'rgba(255,255,255,.55)';
      g.beginPath(); g.arc(m, m, m * r[0], 0, 6.2832); g.stroke();
      h.lineWidth = r[1] + 2; h.strokeStyle = '#ffffff';
      h.beginPath(); h.arc(m, m, m * r[0], 0, 6.2832); h.stroke();
    });
    for (var i = 0; i < 72; i++) {                                    // dotted edge
      var a = i / 72 * 6.2832, x = m + Math.cos(a) * m * .95, y = m + Math.sin(a) * m * .95;
      g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(x, y, 2.4, 0, 6.2832); g.fill();
      h.fillStyle = '#fff'; h.beginPath(); h.arc(x, y, 2.4, 0, 6.2832); h.fill();
    }
    g.textAlign = h.textAlign = 'center'; g.textBaseline = h.textBaseline = 'middle';
    var fs = S * (isGlyph ? .56 : .34);                               // symbol (raised); tickers shrink to fit
    g.font = '800 ' + fs + 'px ' + FONT;
    if (!isGlyph) {
      var w = g.measureText(text).width, maxW = S * .56;
      if (w > maxW) fs *= maxW / w;
    }
    g.font = h.font = '800 ' + fs + 'px ' + FONT;
    var dy = S * .008;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillText(text, m + 5, m + 9);  // soft drop shadow
    g.fillStyle = '#fffaf0'; g.fillText(text, m, m + dy);
    h.fillStyle = '#ffffff'; h.fillText(text, m, m + dy);

    var map = new THREE.CanvasTexture(c); map.encoding = THREE.sRGBEncoding; map.anisotropy = 8;
    var bump = new THREE.CanvasTexture(b); bump.anisotropy = 8;
    return (matCache[idx] = {
      metal: new THREE.MeshStandardMaterial({ color: new THREE.Color(type[2]), metalness: 1, roughness: 0.22, envMapIntensity: 1.4 }),
      face: new THREE.MeshStandardMaterial({ map: map, bumpMap: bump, bumpScale: 2.4, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.2 })
    });
  }

  /* ---------- shared geometry ---------- */
  var T = 0.14;                                                       // coin thickness (unit radius)
  var bodyGeo = new THREE.CylinderGeometry(1, 1, T, 64, 1, false);
  var rimGeo  = new THREE.TorusGeometry(0.955, 0.05, 12, 80);
  var faceGeo = new THREE.CircleGeometry(0.93, 64);

  function makeCoin(idx) {                                            // coin-space: face normal = +Z
    var mt = materialsFor(idx);
    var inner = new THREE.Group();
    inner.add(new THREE.Mesh(bodyGeo, mt.metal));
    [1, -1].forEach(function (side) {
      var rimM = new THREE.Mesh(rimGeo, mt.metal);
      rimM.rotation.x = Math.PI / 2; rimM.position.y = side * T / 2;
      inner.add(rimM);
      var f = new THREE.Mesh(faceGeo, mt.face);
      f.rotation.x = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      if (side === -1) f.rotation.z = Math.PI;                         // keeps back face upright
      f.position.y = side * (T / 2 + 0.002);
      inner.add(f);
    });
    inner.rotation.x = Math.PI / 2;
    var pivot = new THREE.Group();
    pivot.add(inner);
    return pivot;
  }

  /* ---------- physics ---------- */
  var FIXED = 1 / 90;                       // physics step (s)
  var Z_BACK = -9, Z_FRONT = 3;             // depth slab the coins live in
  var SR = 0.13;                            // collision sphere radius (x coin radius)
  var SAMPLES = (function () {              // each coin is a disc of small spheres: centre + 3 rings
    var p = [0, 0, 0];
    [[0.25, 5], [0.55, 10], [0.87, 18]].forEach(function (r) {
      for (var i = 0; i < r[1]; i++) { var a = i / r[1] * 6.283185; p.push(Math.cos(a) * r[0], Math.sin(a) * r[0], 0); }
    });
    return new Float32Array(p);
  })();
  var NS = SAMPLES.length / 3;

  var bodies = [], bag = [], stepNo = 0, simT = 0, acc = 0;
  var W = 1, H = 1, last = 0, running = true, target = 30;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rand(a, b) { return a + Math.random() * (b - a); }

  function nextType() {                      // shuffled bag: every coin type shows up before any repeats
    if (!bag.length) {
      for (var i = 0; i < TYPES.length; i++) bag.push(i);
      bag.push(0, 1, 5);                     // BTC, ETH, SOL appear a bit more often
      for (i = bag.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
    }
    return bag.pop();
  }

  /* visible area (x range, top/bottom y) at depth z for the tilted camera, via the 4 frustum corner rays */
  var rays = [], vis = { xl: 0, xr: 0, yt: 0, yb: 0 };
  function updateRays() {
    var e = camera.matrixWorld.elements, tH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    var r = [e[0], e[1], e[2]], u = [e[4], e[5], e[6]], f = [-e[8], -e[9], -e[10]];
    rays = [];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (ab) {
      var A = ab[0] * tH * camera.aspect, B = ab[1] * tH;
      rays.push([f[0] + A * r[0] + B * u[0], f[1] + A * r[1] + B * u[1], f[2] + A * r[2] + B * u[2]]);
    });
  }
  function visible(z) {
    var P = camera.position, xs = [], ys = [];
    for (var i = 0; i < 4; i++) {
      var d = rays[i], t = (z - P.z) / d[2];
      xs.push(P.x + t * d[0]); ys.push(P.y + t * d[1]);
    }
    vis.xl = Math.max(xs[0], xs[2]); vis.xr = Math.min(xs[1], xs[3]);
    vis.yb = Math.min(ys[0], ys[1]); vis.yt = Math.max(ys[2], ys[3]);
    return vis;
  }

  function spawn(initial) {
    var s = Math.pow(Math.random(), 1.35) * (CONFIG.maxSize - CONFIG.minSize) + CONFIG.minSize;  // mostly small, some big
    var obj = makeCoin(nextType());
    obj.scale.setScalar(s);
    var m = s * s * s;
    var vt = CONFIG.fallSpeed * Math.sqrt(s) * rand(.9, 1.12);        // terminal speed grows with size
    var b = {
      obj: obj, s: s, m: m, vt: vt, k: CONFIG.gravity / vt,
      x: 0, y: 0, z: 0, vx: 0, vy: -vt, vz: 0,
      qx: 0, qy: 0, qz: 0, qw: 1, Lx: 0, Ly: 0, Lz: 0,
      nx: 0, ny: 0, nz: 1, wx: 0, wy: 0, wz: 0,
      ph: rand(0, 6.28), ph2: rand(0, 6.28), ph3: rand(0, 6.28),
      sx: new Float32Array(NS * 3), stamp: -1
    };
    // orientation: roughly facing the camera, random roll
    var n = new THREE.Vector3(rand(-.7, .7), rand(-.2, .8), 1).normalize();
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand(0, 6.28)));
    b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w;
    axes(b);
    // angular momentum: mostly a flip about a diameter (like a tossed coin) + a little spin about its normal
    var ax = Math.random() * 6.283, ux = Math.cos(ax), uy = Math.sin(ax), uz = rand(-.5, .5);
    var d = ux * b.nx + uy * b.ny + uz * b.nz;                         // make axis lie in the coin's plane
    ux -= d * b.nx; uy -= d * b.ny; uz -= d * b.nz;
    var ul = Math.hypot(ux, uy, uz) || 1;
    var tum = CONFIG.tumble * rand(.35, 1.1) * (Math.random() < .5 ? -1 : 1), spin = rand(-.35, .35);
    var Lt = m * s * s * .25 * tum, Ln = m * s * s * .5 * spin;
    b.Lx = Lt * ux / ul + Ln * b.nx; b.Ly = Lt * uy / ul + Ln * b.ny; b.Lz = Lt * uz / ul + Ln * b.nz;

    // position: find a spot that doesn't overlap anyone
    for (var tries = 0; tries < 30; tries++) {
      b.z = rand(Z_BACK + s * .6, Z_FRONT - s);
      var v = visible(b.z);
      b.x = rand(v.xl, v.xr);
      b.y = initial ? rand(v.yb - s, v.yt + 2) : v.yt + s * 1.6 + rand(0, 2.5) + tries * .4;
      var ok = true;
      for (var i = 0; i < bodies.length; i++) {
        var o = bodies[i], dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z, rr = (o.s + s) * 1.02;
        if (dx * dx + dy * dy + dz * dz < rr * rr) { ok = false; break; }
      }
      if (ok) break;
    }
    scene.add(obj);
    sync(b);
    return b;
  }

  function sync(b) {
    b.obj.position.set(b.x, b.y, b.z);
    b.obj.quaternion.set(b.qx, b.qy, b.qz, b.qw);
  }

  function axes(b) {                          // coin normal (local +Z) in world space
    var x = b.qx, y = b.qy, z = b.qz, w = b.qw;
    b.nx = 2 * (x * z + w * y); b.ny = 2 * (y * z - w * x); b.nz = 1 - 2 * (x * x + y * y);
  }
  function omega(b) {                         // omega = I^-1 L for a thin disc (Iz = m s^2 / 2, Ix = Iy = m s^2 / 4)
    var c = 4 / (b.m * b.s * b.s), dn = b.nx * b.Lx + b.ny * b.Ly + b.nz * b.Lz;
    b.wx = c * (b.Lx - .5 * dn * b.nx); b.wy = c * (b.Ly - .5 * dn * b.ny); b.wz = c * (b.Lz - .5 * dn * b.nz);
  }
  function invI(b, x, y, z, out) {            // I^-1 * vector
    var c = 4 / (b.m * b.s * b.s), dn = b.nx * x + b.ny * y + b.nz * z;
    out[0] = c * (x - .5 * dn * b.nx); out[1] = c * (y - .5 * dn * b.ny); out[2] = c * (z - .5 * dn * b.nz);
  }

  var tmp = [0, 0, 0], tmp2 = [0, 0, 0];

  function samples(b) {                       // world positions of the coin's collision spheres
    if (b.stamp === stepNo) return;
    b.stamp = stepNo;
    var x = b.qx, y = b.qy, z = b.qz, w = b.qw, s = b.s;
    var exx = 1 - 2 * (y * y + z * z), exy = 2 * (x * y + w * z), exz = 2 * (x * z - w * y);
    var eyx = 2 * (x * y - w * z), eyy = 1 - 2 * (x * x + z * z), eyz = 2 * (y * z + w * x);
    for (var i = 0; i < NS; i++) {
      var lx = SAMPLES[i * 3] * s, ly = SAMPLES[i * 3 + 1] * s;
      b.sx[i * 3] = b.x + exx * lx + eyx * ly;
      b.sx[i * 3 + 1] = b.y + exy * lx + eyy * ly;
      b.sx[i * 3 + 2] = b.z + exz * lx + eyz * ly;
    }
  }

  function collide(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, R = a.s + b.s;
    if (dx * dx + dy * dy + dz * dz > R * R) return;                   // bounding spheres don't touch
    samples(a); samples(b);
    var rr = SR * (a.s + b.s), best = rr * rr, bi = -1, bj = -1;
    for (var i = 0; i < NS; i++) {
      var ax = a.sx[i * 3], ay = a.sx[i * 3 + 1], az = a.sx[i * 3 + 2];
      for (var j = 0; j < NS; j++) {
        var ex = b.sx[j * 3] - ax, ey = b.sx[j * 3 + 1] - ay, ez = b.sx[j * 3 + 2] - az, d2 = ex * ex + ey * ey + ez * ez;
        if (d2 < best) { best = d2; bi = i; bj = j; }
      }
    }
    if (bi < 0) return;
    var px = a.sx[bi * 3], py = a.sx[bi * 3 + 1], pz = a.sx[bi * 3 + 2];
    var nx = b.sx[bj * 3] - px, ny = b.sx[bj * 3 + 1] - py, nz = b.sx[bj * 3 + 2] - pz;
    var d = Math.sqrt(best);
    if (d < 1e-5) { nx = dx; ny = dy; nz = dz; d = Math.hypot(nx, ny, nz) || 1; }
    nx /= d; ny /= d; nz /= d;
    var pen = rr - Math.sqrt(best);
    var cx = px + nx * (SR * a.s - pen / 2), cy = py + ny * (SR * a.s - pen / 2), cz = pz + nz * (SR * a.s - pen / 2);

    // separate (mass weighted)
    var ima = 1 / a.m, imb = 1 / b.m, sum = ima + imb, push = Math.max(pen - 0.004, 0) * .8 / sum;
    a.x -= nx * push * ima; a.y -= ny * push * ima; a.z -= nz * push * ima;
    b.x += nx * push * imb; b.y += ny * push * imb; b.z += nz * push * imb;

    // contact velocity
    omega(a); omega(b);
    var rax = cx - a.x, ray = cy - a.y, raz = cz - a.z, rbx = cx - b.x, rby = cy - b.y, rbz = cz - b.z;
    var vx = (b.vx + b.wy * rbz - b.wz * rby) - (a.vx + a.wy * raz - a.wz * ray);
    var vy = (b.vy + b.wz * rbx - b.wx * rbz) - (a.vy + a.wz * rax - a.wx * raz);
    var vz = (b.vz + b.wx * rby - b.wy * rbx) - (a.vz + a.wx * ray - a.wy * rax);
    var vn = vx * nx + vy * ny + vz * nz;
    if (vn >= 0) return;                                               // already separating

    function eff(dx_, dy_, dz_) {                                      // 1 / effective mass along direction
      var cax = ray * dz_ - raz * dy_, cay = raz * dx_ - rax * dz_, caz = rax * dy_ - ray * dx_;
      invI(a, cax, cay, caz, tmp);
      var ka = (tmp[1] * raz - tmp[2] * ray) * dx_ + (tmp[2] * rax - tmp[0] * raz) * dy_ + (tmp[0] * ray - tmp[1] * rax) * dz_;
      var cbx = rby * dz_ - rbz * dy_, cby = rbz * dx_ - rbx * dz_, cbz = rbx * dy_ - rby * dx_;
      invI(b, cbx, cby, cbz, tmp2);
      var kb = (tmp2[1] * rbz - tmp2[2] * rby) * dx_ + (tmp2[2] * rbx - tmp2[0] * rbz) * dy_ + (tmp2[0] * rby - tmp2[1] * rbx) * dz_;
      return sum + ka + kb;
    }
    function apply(jx, jy, jz) {                                       // impulse j on b, -j on a
      a.vx -= jx * ima; a.vy -= jy * ima; a.vz -= jz * ima;
      b.vx += jx * imb; b.vy += jy * imb; b.vz += jz * imb;
      a.Lx -= ray * jz - raz * jy; a.Ly -= raz * jx - rax * jz; a.Lz -= rax * jy - ray * jx;
      b.Lx += rby * jz - rbz * jy; b.Ly += rbz * jx - rbx * jz; b.Lz += rbx * jy - rby * jx;
    }
    var e = vn > -0.12 ? 0 : CONFIG.bounce;                            // no jitter for tiny touches
    var jn = -(1 + e) * vn / eff(nx, ny, nz);
    apply(jn * nx, jn * ny, jn * nz);

    // friction (Coulomb), using the post-impulse contact velocity
    omega(a); omega(b);
    vx = (b.vx + b.wy * rbz - b.wz * rby) - (a.vx + a.wy * raz - a.wz * ray);
    vy = (b.vy + b.wz * rbx - b.wx * rbz) - (a.vy + a.wz * rax - a.wx * raz);
    vz = (b.vz + b.wx * rby - b.wy * rbx) - (a.vz + a.wx * ray - a.wy * rax);
    vn = vx * nx + vy * ny + vz * nz;
    var tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, tl = Math.hypot(tx, ty, tz);
    if (tl > 1e-5) {
      tx /= tl; ty /= tl; tz /= tl;
      var jt = Math.min(tl / eff(tx, ty, tz), CONFIG.friction * jn);
      apply(-jt * tx, -jt * ty, -jt * tz);
    }
  }

  function physicsStep(h) {
    stepNo++; simT += h;
    var t = simT, Wd = CONFIG.wind, G = CONFIG.gravity;
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i];
      axes(b);
      // drifting air currents (smooth, slowly changing)
      var wx = Wd * (Math.sin(.31 * t + .7 * b.y + 1.3 * b.z) + .5 * Math.sin(.17 * t - .4 * b.y + b.x * .2));
      var wz = Wd * .5 * Math.sin(.23 * t + .5 * b.x + .3 * b.y);
      var rx = b.vx - wx, ry = b.vy, rz = b.vz - wz, sp = Math.hypot(rx, ry, rz);
      // linear: gravity + drag => terminal velocity
      b.vx += -b.k * rx * h; b.vy += (-G - b.k * ry) * h; b.vz += -b.k * rz * h;
      // aerodynamic torque on a disc: turns it broadside to the airflow (-> flutter)
      if (sp > 1e-4) {
        var hx = rx / sp, hy = ry / sp, hz = rz / sp, dn = b.nx * hx + b.ny * hy + b.nz * hz;
        var cx = b.ny * hz - b.nz * hy, cy = b.nz * hx - b.nx * hz, cz = b.nx * hy - b.ny * hx;
        var A = CONFIG.flutter * b.m * b.s * b.s * sp * sp * dn;
        b.Lx += A * cx * h; b.Ly += A * cy * h; b.Lz += A * cz * h;
      }
      // light turbulence so coins never go fully still
      var tq = .06 * b.m * b.s * b.s;
      b.Lx += tq * Math.sin(.9 * t + b.ph) * h; b.Ly += tq * Math.sin(.7 * t + b.ph2) * h; b.Lz += tq * Math.sin(.5 * t + b.ph3) * h * .5;
      // rotational air drag
      var damp = 1 - .05 * h; b.Lx *= damp; b.Ly *= damp; b.Lz *= damp;
      // integrate position
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      // integrate orientation: q += 0.5 * (omega, 0) * q * h
      omega(b);
      var qx = b.qx, qy = b.qy, qz = b.qz, qw = b.qw, ox = b.wx, oy = b.wy, oz = b.wz, hh = .5 * h;
      b.qx += hh * (ox * qw + oy * qz - oz * qy);
      b.qy += hh * (oy * qw + oz * qx - ox * qz);
      b.qz += hh * (oz * qw + ox * qy - oy * qx);
      b.qw += hh * (-ox * qx - oy * qy - oz * qz);
      var ql = 1 / Math.hypot(b.qx, b.qy, b.qz, b.qw);
      b.qx *= ql; b.qy *= ql; b.qz *= ql; b.qw *= ql;
    }
    // coin <-> coin
    for (i = 0; i < bodies.length; i++) for (var j = i + 1; j < bodies.length; j++) collide(bodies[i], bodies[j]);
    // soft walls: left / right edges of the screen and the front / back of the slab
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      var v = visible(b.z), m = b.s * .35;
      if (b.x < v.xl - m) { b.x = v.xl - m; if (b.vx < 0) b.vx *= -.3; }
      if (b.x > v.xr + m) { b.x = v.xr + m; if (b.vx > 0) b.vx *= -.3; }
      if (b.z < Z_BACK + b.s * .6) { b.z = Z_BACK + b.s * .6; if (b.vz < 0) b.vz *= -.3; }
      if (b.z > Z_FRONT - b.s) { b.z = Z_FRONT - b.s; if (b.vz > 0) b.vz *= -.3; }
    }
  }

  function recycle() {                        // infinite supply: anything that fell out of view returns at the top
    for (var i = 0; i < bodies.length; i++) {
      var b = bodies[i], v = visible(b.z);
      if (b.y < v.yb - b.s * 2.2) {
        scene.remove(b.obj);
        bodies[i] = spawn(false);
      }
    }
  }

  function ensureCount() {
    target = Math.max(CONFIG.minCount, Math.min(CONFIG.maxCount, Math.round(CONFIG.count * (W * H) / (1280 * 720))));
    while (bodies.length < target) bodies.push(spawn(true));
    while (bodies.length > target) scene.remove(bodies.pop().obj);
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    updateRays();
    ensureCount();
  }

  function frame(ts) {
    if (!running) return;
    var t = ts / 1000, dt = Math.min(.05, last ? t - last : 0); last = t;
    acc += dt * CONFIG.timeScale;
    var n = 0;
    while (acc >= FIXED && n++ < 8) { physicsStep(FIXED); acc -= FIXED; }
    recycle();
    for (var i = 0; i < bodies.length; i++) sync(bodies[i]);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () {
    running = !document.hidden; last = 0;
    if (running && !reduce) requestAnimationFrame(frame);
  });

  function start() {
    resize();
    if (reduce) {                              // reduced motion: one still frame, no animation
      for (var i = 0; i < bodies.length; i++) sync(bodies[i]);
      renderer.render(scene, camera);
    } else requestAnimationFrame(frame);
  }
  // wait briefly for fonts so symbols render with the right glyphs
  if (document.fonts && document.fonts.ready) {
    var done = false, go = function () { if (!done) { done = true; start(); } };
    document.fonts.ready.then(go); setTimeout(go, 1200);
  } else start();

  window.__coinDebug = { bodies: function () { return bodies; }, config: CONFIG };   // handy for testing in the console
})();
