// DSM Reset Arena — arena 3D (Three.js). Hanya menggambar; aturan ada di engine.js.
(function () {
  'use strict';
  const T = window.THREE, E = window.Engine, W = E.W, H = E.H, N = W * H;
  const H_EMPTY = 0.1, H_OWN = 0.36, H_STRONG = 0.6;
  const wx = (i) => i % W - (W - 1) / 2, wz = (i) => ((i / W) | 0) - (H - 1) / 2;
  const lin = (hex) => new T.Color(hex).convertSRGBToLinear();
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const jit = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  const pal = {
    p: [lin('#f5c842'), lin('#f07272'), lin('#7e8ef6'), lin('#4cc2ea')],
    slate: lin('#2b3554'), rock: lin('#1a2036'), stone: lin('#d9dce6'), dark: lin('#2a2f44'),
    cyan: lin('#4cc2ea'), red: lin('#ff5a5a'), white: lin('#ffffff'), skin: lin('#f3cfa8'),
    gold: lin('#f5c842'), metal: lin('#565d75'), wood: lin('#7a5230'), hair: lin('#6b3d1c'),
    fire: lin('#ff9a3c'), stun: lin('#7c839a'), smoke: lin('#9aa3b8')
  };

  let el, renderer, scene, camera, cb = {}, S = null, V = null;
  const clock = new T.Clock(), ray = new T.Raycaster(), ptr = new T.Vector2();
  const tiles = [], tileMeshes = [], parts = [], flames = [], rocks = [];
  let actors, overlay, motes;
  let castles = [], heroes = [], princesses = [];
  const cannons = new Map(), pickups = new Map();
  const cam = { az: -0.9, azT: 0, zoom: 1.7, zoomT: 1, dist: 24, distT: 24, shake: 0, spin: false, el: 0.93, elT: 0.93, top: false, px: 0, pz: 0, pxT: 0, pzT: 0 };
  const TEX = {}, GEO = {};

  // ---------- tekstur prosedural ----------
  function canvasTex(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  function makeTextures() {
    TEX.stone = canvasTex(256, (x, s) => {
      x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, s, s);
      for (let n = 0; n < 1400; n++) {
        const v = 150 + Math.random() * 90 | 0;
        x.fillStyle = `rgba(${v},${v},${v},${0.18 + Math.random() * 0.25})`;
        x.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 5, 1 + Math.random() * 5);
      }
      x.strokeStyle = 'rgba(70,70,70,.45)'; x.lineWidth = 1.2;
      for (let n = 0; n < 5; n++) {
        let px = Math.random() * s, py = Math.random() * s;
        x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 5; k++) { px += (Math.random() - 0.5) * 50; py += (Math.random() - 0.5) * 50; x.lineTo(px, py); }
        x.stroke();
      }
      const g = x.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    });
    TEX.stone.wrapS = TEX.stone.wrapT = T.RepeatWrapping;
    TEX.stone.offset.set(0.5, 0.5);

    TEX.glow = canvasTex(128, (x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)');
      g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    });
    TEX.rune = canvasTex(128, (x, s) => {
      x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineJoin = 'round';
      x.translate(s / 2, s / 2);
      x.beginPath(); x.moveTo(0, -46); x.lineTo(46, 0); x.lineTo(0, 46); x.lineTo(-46, 0); x.closePath(); x.stroke();
      x.lineWidth = 3;
      x.beginPath(); x.moveTo(0, -24); x.lineTo(24, 0); x.lineTo(0, 24); x.lineTo(-24, 0); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(0, -46); x.lineTo(0, -24); x.moveTo(0, 46); x.lineTo(0, 24);
      x.moveTo(-46, 0); x.lineTo(-24, 0); x.moveTo(46, 0); x.lineTo(24, 0); x.stroke();
    });
    TEX.bracket = canvasTex(128, (x, s) => {
      x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'square';
      const a = 10, b = 40, e = s - 10;
      x.beginPath();
      x.moveTo(a, b); x.lineTo(a, a); x.lineTo(b, a);
      x.moveTo(e - 30, a); x.lineTo(e, a); x.lineTo(e, b);
      x.moveTo(e, e - 30); x.lineTo(e, e); x.lineTo(e - 30, e);
      x.moveTo(b, e); x.lineTo(a, e); x.lineTo(a, e - 30);
      x.stroke();
    });
    TEX.crate = canvasTex(128, (x, s) => {
      x.fillStyle = '#9a6a34'; x.fillRect(0, 0, s, s);
      for (let n = 0; n < 4; n++) { x.fillStyle = n % 2 ? '#8a5c2a' : '#a8763c'; x.fillRect(0, n * 32, s, 30); }
      x.strokeStyle = '#4e3212'; x.lineWidth = 12; x.strokeRect(6, 6, s - 12, s - 12);
      x.fillStyle = '#ffd95a'; x.font = 'bold 84px Bahnschrift, Segoe UI, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', s / 2, s / 2 + 6);
    });
    TEX.sky = canvasTex(512, (x, s) => {
      const g = x.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#03050c'); g.addColorStop(0.45, '#0a1230'); g.addColorStop(0.72, '#1c2358');
      g.addColorStop(0.86, '#3a2a63'); g.addColorStop(1, '#0a0d1c');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
      for (let n = 0; n < 220; n++) {
        x.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`;
        const r = Math.random() * 1.3;
        x.fillRect(Math.random() * s, Math.random() * s * 0.7, r, r);
      }
    });
  }

  function makeGeometry() {
    const s = 0.45, r = 0.07, sh = new T.Shape();
    sh.moveTo(-s + r, -s); sh.lineTo(s - r, -s); sh.quadraticCurveTo(s, -s, s, -s + r);
    sh.lineTo(s, s - r); sh.quadraticCurveTo(s, s, s - r, s);
    sh.lineTo(-s + r, s); sh.quadraticCurveTo(-s, s, -s, s - r);
    sh.lineTo(-s, -s + r); sh.quadraticCurveTo(-s, -s, -s + r, -s);
    GEO.tile = new T.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 2, curveSegments: 3 });
    GEO.tile.rotateX(-Math.PI / 2).translate(0, 0.05, 0);
    GEO.plane = new T.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
    GEO.ring = new T.TorusGeometry(0.34, 0.03, 8, 32).rotateX(Math.PI / 2);
    GEO.wave = new T.RingGeometry(0.34, 0.46, 36).rotateX(-Math.PI / 2);
    GEO.ball = new T.SphereGeometry(0.1, 12, 10);
    GEO.chip = new T.BoxGeometry(0.11, 0.11, 0.11);
    GEO.box = new T.BoxGeometry(1, 1, 1);
    GEO.sphere = new T.SphereGeometry(1, 18, 14);
    GEO.dome = new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    GEO.cyl = new T.CylinderGeometry(1, 1, 1, 14);
    GEO.cone = new T.ConeGeometry(1, 1, 14);
    GEO.tube = new T.CylinderGeometry(1, 1, 1, 12, 1, true);
    GEO.torus = new T.TorusGeometry(1, 0.14, 8, 22).rotateX(Math.PI / 2);
    GEO.rock = new T.DodecahedronGeometry(1, 0);
  }

  // ---------- pembantu ----------
  const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.05 }, o));
  const glowMat = (color, opacity, o) => new T.MeshBasicMaterial(Object.assign({ color, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }, o));
  function add(parent, geo, material, pos, scale, rot) {
    const m = new T.Mesh(geo, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (scale != null) { if (scale.length) m.scale.set(scale[0], scale[1], scale[2]); else m.scale.setScalar(scale); }
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(m);
    return m;
  }
  function sprite(color, size, opacity, additive) {
    const sp = new T.Sprite(new T.SpriteMaterial({
      map: TEX.glow, color, transparent: true, opacity: opacity == null ? 1 : opacity,
      depthWrite: false, blending: additive === false ? T.NormalBlending : T.AdditiveBlending, toneMapped: false
    }));
    sp.scale.setScalar(size);
    return sp;
  }
  function shadowed(g) {
    g.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function clear(group) {
    while (group.children.length) {
      const c = group.children[0];
      group.remove(c);
      if (c.userData.own && c.material) c.material.dispose();
    }
  }

  // ---------- model ----------
  function buildCastle(k) {
    const g = new T.Group(), pc = pal.p[k];
    const stone = mat(pc.clone().lerp(pal.stone, 0.8), { map: TEX.stone, roughness: 0.85 });
    const roof = mat(pc, { roughness: 0.45 }), dark = mat(pal.dark);
    const gold = mat(pal.gold, { metalness: 0.85, roughness: 0.3 });
    const lit = new T.MeshBasicMaterial({ color: lin('#ffd98a'), toneMapped: false });
    add(g, GEO.cyl, stone, [0, 0.05, 0], [0.55, 0.1, 0.55]);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = sx * 0.36, z = sz * 0.36;
      add(g, GEO.cyl, stone, [x, 0.35, z], [0.11, 0.5, 0.11]);
      add(g, GEO.cyl, stone, [x, 0.63, z], [0.14, 0.07, 0.14]);
      add(g, GEO.cone, roof, [x, 0.8, z], [0.16, 0.28, 0.16]);
      add(g, GEO.sphere, gold, [x, 0.95, z], 0.028);
    }
    for (let side = 0; side < 4; side++) {
      const w = new T.Group();
      add(w, GEO.box, stone, [0, 0.23, 0.36], [0.6, 0.26, 0.07]);
      for (const o of [-0.2, 0, 0.2]) add(w, GEO.box, stone, [o, 0.395, 0.36], [0.1, 0.07, 0.08]);
      if (side === 0) add(w, GEO.box, dark, [0, 0.2, 0.375], [0.2, 0.2, 0.06]);
      w.rotation.y = side * Math.PI / 2;
      g.add(w);
    }
    add(g, GEO.cyl, stone, [0, 0.5, -0.08], [0.21, 0.8, 0.21]);
    add(g, GEO.cyl, stone, [0, 0.92, -0.08], [0.26, 0.08, 0.26]);
    for (let n = 0; n < 8; n++) {
      const a = n * Math.PI / 4;
      add(g, GEO.box, stone, [Math.sin(a) * 0.23, 1.0, -0.08 + Math.cos(a) * 0.23], [0.07, 0.08, 0.07], [0, a, 0]);
    }
    for (const a of [-0.6, 0, 0.6]) add(g, GEO.box, lit, [Math.sin(a) * 0.212, 0.58, -0.08 + Math.cos(a) * 0.212], [0.05, 0.1, 0.012], [0, a, 0]);
    add(g, GEO.cyl, gold, [-0.36, 1.18, -0.36], [0.012, 0.5, 0.012]);
    const flag = new T.Group();
    add(flag, GEO.box, mat(pc), [0.13, 0, 0], [0.26, 0.15, 0.008]);
    flag.position.set(-0.36, 1.34, -0.36);
    g.add(flag);
    shadowed(g);
    const light = new T.PointLight(pc, 0.9, 5, 2);
    light.position.set(0, 1.5, 0.4);
    g.add(light);
    g.scale.setScalar(1.2);
    const ci = S.castles[k][1] * W + S.castles[k][0];
    g.position.set(wx(ci), H_OWN, wz(ci));
    g.userData = { flag, seed: k * 1.7 };
    return g;
  }

  function buildHero(k, cls) {
    const g = new T.Group(), fig = new T.Group(), pc = pal.p[k];
    const bodyMat = mat(pc, { roughness: 0.5 }), deep = mat(pc.clone().lerp(pal.rock, 0.5));
    const skin = mat(pal.skin), dark = mat(pal.dark), gold = mat(pal.gold, { metalness: 0.85, roughness: 0.3 });
    const metal = mat(pal.metal, { metalness: 0.8, roughness: 0.35 }), eye = mat(lin('#1a1a24'));
    const legs = [];
    for (const sx of [-1, 1]) {
      const hip = new T.Group();
      hip.position.set(sx * 0.06, 0.2, 0);
      add(hip, GEO.box, dark, [0, -0.1, 0], [0.08, 0.2, 0.09]);
      add(hip, GEO.box, deep, [0, -0.19, 0.02], [0.09, 0.05, 0.13]);
      fig.add(hip); legs.push(hip);
    }
    add(fig, GEO.cyl, bodyMat, [0, 0.33, 0], [0.13, 0.26, 0.13]);
    add(fig, GEO.cyl, deep, [0, 0.42, 0], [0.15, 0.1, 0.15]);
    add(fig, GEO.torus, gold, [0, 0.22, 0], 0.13);
    for (const sx of [-1, 1]) {
      add(fig, GEO.cyl, deep, [sx * 0.17, 0.34, 0], [0.035, 0.2, 0.035], [0, 0, sx * 0.3]);
      add(fig, GEO.sphere, skin, [sx * 0.2, 0.24, 0], 0.04);
    }
    add(fig, GEO.sphere, skin, [0, 0.57, 0], 0.12);
    for (const sx of [-1, 1]) add(fig, GEO.sphere, eye, [sx * 0.045, 0.585, 0.105], 0.02);

    if (cls === 'builder') {
      add(fig, GEO.dome, gold, [0, 0.6, 0], 0.135);
      add(fig, GEO.cyl, gold, [0, 0.6, 0.02], [0.16, 0.015, 0.17]);
      add(fig, GEO.cyl, mat(pal.wood), [0.22, 0.4, 0.04], [0.015, 0.34, 0.015], [0.3, 0, 0]);
      add(fig, GEO.box, metal, [0.22, 0.56, 0.09], [0.13, 0.07, 0.07]);
    } else if (cls === 'runner') {
      add(fig, GEO.dome, mat(pal.hair), [0, 0.6, -0.01], 0.125);
      add(fig, GEO.torus, mat(pal.white), [0, 0.62, 0], 0.115);
      add(fig, GEO.box, mat(pal.white), [0, 0.47, -0.2], [0.06, 0.03, 0.3], [-0.35, 0, 0]);
      add(fig, GEO.box, mat(pal.white), [0.05, 0.5, -0.17], [0.05, 0.03, 0.22], [-0.6, 0.2, 0]);
    } else if (cls === 'gunner') {
      add(fig, GEO.dome, metal, [0, 0.59, 0], 0.14);
      add(fig, GEO.box, mat(lin('#12141c')), [0, 0.6, 0.1], [0.2, 0.04, 0.06]);
      add(fig, GEO.box, metal, [0, 0.36, -0.15], [0.18, 0.22, 0.1]);
      add(fig, GEO.cyl, metal, [0.11, 0.52, -0.1], [0.04, 0.34, 0.04], [0.9, 0, 0]);
    } else {
      add(fig, GEO.cyl, deep, [0, 0.66, 0], [0.2, 0.015, 0.2]);
      add(fig, GEO.cone, deep, [0, 0.84, 0], [0.12, 0.36, 0.12]);
      add(fig, GEO.cyl, mat(pal.wood), [0.22, 0.42, 0.04], [0.016, 0.8, 0.016]);
      add(fig, GEO.sphere, new T.MeshBasicMaterial({ color: pal.cyan, toneMapped: false }), [0.22, 0.85, 0.04], 0.05);
      const orb = sprite(pal.cyan, 0.5, 0.9);
      orb.position.set(0.22, 0.85, 0.04);
      fig.add(orb);
    }
    shadowed(fig);
    fig.scale.setScalar(1.15);
    g.add(fig);

    const ring = add(g, GEO.ring, glowMat(pc, 0.95), [0, 0.04, 0]);
    const halo = sprite(pc, 1.5, 0.35);
    halo.position.y = 0.3;
    g.add(halo);
    const stars = new T.Group();
    for (let n = 0; n < 3; n++) add(stars, GEO.sphere, new T.MeshBasicMaterial({ color: pal.gold, toneMapped: false }), [Math.cos(n * 2.09) * 0.2, 0, Math.sin(n * 2.09) * 0.2], 0.04);
    stars.position.y = 1.0;
    g.add(stars);
    g.userData = { fig, ring, halo, stars, legs, bodyMat, color: pc.clone(), cell: -1, queue: [], seg: null, rest: V3(0, 0, 0), face: 0, stun: false, me: false };
    return g;
  }

  function buildPrincess(k) {
    const g = new T.Group(), fig = new T.Group(), pc = pal.p[k];
    const dress = mat(pc.clone().lerp(pal.white, 0.3), { roughness: 0.45 }), white = mat(pal.white), skin = mat(pal.skin);
    const gold = mat(pal.gold, { metalness: 0.85, roughness: 0.25, emissive: pal.gold, emissiveIntensity: 0.35 });
    add(fig, GEO.cone, dress, [0, 0.17, 0], [0.17, 0.34, 0.17]);
    add(fig, GEO.torus, white, [0, 0.02, 0], 0.15);
    add(fig, GEO.cyl, dress, [0, 0.38, 0], [0.065, 0.13, 0.065]);
    for (const sx of [-1, 1]) add(fig, GEO.cyl, skin, [sx * 0.09, 0.36, 0.02], [0.022, 0.15, 0.022], [0.3, 0, sx * 0.5]);
    add(fig, GEO.sphere, skin, [0, 0.51, 0], 0.085);
    add(fig, GEO.sphere, mat(pal.hair), [0, 0.52, -0.025], [0.092, 0.09, 0.085]);
    add(fig, GEO.cone, mat(pal.hair), [0, 0.42, -0.08], [0.05, 0.2, 0.05], [0.25, 0, 0]);
    add(fig, GEO.tube, mat(pal.gold, { metalness: 0.85, roughness: 0.25, emissive: pal.gold, emissiveIntensity: 0.35, side: T.DoubleSide }), [0, 0.6, 0], [0.065, 0.045, 0.065]);
    for (let n = 0; n < 5; n++) add(fig, GEO.cone, gold, [Math.sin(n * 1.257) * 0.065, 0.64, Math.cos(n * 1.257) * 0.065], [0.014, 0.045, 0.014]);
    shadowed(fig);
    fig.scale.setScalar(1.15);
    g.add(fig);
    const beam = sprite(pc, 1, 0.8);
    beam.scale.set(0.7, 4.5, 1);
    beam.position.y = 2.2;
    g.add(beam);
    const halo = sprite(pal.gold, 0.8, 0.5);
    halo.position.y = 0.6;
    g.add(halo);
    g.userData = { mode: 'home', by: -1, target: V3(0, 0, 0), beam };
    return g;
  }

  function buildCannon(owner) {
    const g = new T.Group(), body = new T.Group();
    const metal = mat(pal.metal, { metalness: 0.85, roughness: 0.32 }), darkMetal = mat(lin('#20242f'), { metalness: 0.8, roughness: 0.4 });
    const gold = mat(pal.gold, { metalness: 0.85, roughness: 0.3 });
    add(body, GEO.cyl, darkMetal, [0, 0.05, 0], [0.28, 0.1, 0.28]);
    add(body, GEO.torus, gold, [0, 0.1, 0], 0.25);
    add(body, GEO.cyl, mat(pal.p[owner], { metalness: 0.35, roughness: 0.4 }), [0, 0.17, 0], [0.19, 0.14, 0.19]);
    add(body, GEO.dome, metal, [0, 0.24, 0], 0.17);
    for (const [dx, dz] of E.DIRS) {
      const rot = dz ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
      add(body, GEO.cyl, darkMetal, [dx * 0.3, 0.2, dz * 0.3], [0.05, 0.3, 0.05], rot);
      add(body, GEO.torus, gold, [dx * 0.44, 0.2, dz * 0.44], 0.055, rot);
    }
    shadowed(body);
    g.add(body);
    const ring = add(g, GEO.ring, glowMat(pal.cyan, 0.8), [0, 0.03, 0], 1.25);
    g.userData = { ring, body, owner, kick: 0, grow: 0.01 };
    return g;
  }

  function buildPickup() {
    const g = new T.Group();
    const box = add(g, GEO.box, mat(pal.white, { map: TEX.crate, emissive: pal.gold, emissiveIntensity: 0.12 }), [0, 0, 0], 0.42);
    box.castShadow = true;
    const beam = sprite(pal.gold, 1, 0.5);
    beam.scale.set(0.6, 3.6, 1);
    beam.position.y = 1.5;
    g.add(beam);
    g.add(sprite(pal.gold, 1.3, 0.45));
    g.userData = { box };
    return g;
  }

  // ---------- lingkungan ----------
  function buildWorld() {
    scene.background = TEX.sky;
    scene.fog = new T.FogExp2(0x0a1030, 0.012);

    scene.add(new T.HemisphereLight(0xbfd0ff, 0x1a1430, 0.5));
    const key = new T.DirectionalLight(0xffe4be, 1.5);
    key.position.set(-8, 16, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 1, far: 45 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    scene.add(key);
    const rim = new T.DirectionalLight(0x6fa8ff, 0.55);
    rim.position.set(9, 7, -11);
    scene.add(rim);

    const slabTex = TEX.stone.clone();
    slabTex.needsUpdate = true;
    slabTex.repeat.set(7, 5);
    const slab = add(scene, GEO.box, mat(pal.rock, { map: slabTex, roughness: 0.9 }), [0, -0.36, 0], [W + 1.3, 0.72, H + 1.3]);
    slab.receiveShadow = true;
    const trim = mat(pal.gold, { metalness: 0.85, roughness: 0.35, emissive: pal.gold, emissiveIntensity: 0.12 });
    for (const sz of [-1, 1]) add(scene, GEO.box, trim, [0, 0.01, sz * (H / 2 + 0.6)], [W + 1.34, 0.07, 0.09]);
    for (const sx of [-1, 1]) add(scene, GEO.box, trim, [sx * (W / 2 + 0.6), 0.01, 0], [0.09, 0.07, H + 1.34]);

    const under = new T.Mesh(new T.ConeGeometry(9.6, 8, 9), mat(pal.rock.clone().multiplyScalar(0.7), { flatShading: true, roughness: 1 }));
    under.rotation.x = Math.PI;
    under.scale.z = (H + 1.3) / (W + 1.3);
    under.position.y = -4.72;
    scene.add(under);
    const underGlow = sprite(pal.cyan, 34, 0.22);
    underGlow.position.y = -7;
    scene.add(underGlow);

    for (let n = 0; n < 9; n++) {
      const a = n * 0.7 + 0.3, r = 12 + jit(n) * 6;
      const m = add(scene, GEO.rock, mat(pal.rock, { flatShading: true, roughness: 1 }), [Math.cos(a) * r, -2 + jit(n + 9) * 5, Math.sin(a) * r * 0.8], 0.4 + jit(n + 20) * 0.9);
      m.userData = { y: m.position.y, s: jit(n + 30) * 6 };
      rocks.push(m);
    }

    const pillar = mat(pal.dark, { map: TEX.stone, roughness: 0.9 });
    const metal = mat(pal.metal, { metalness: 0.8, roughness: 0.4 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = sx * (W / 2 + 0.6), z = sz * (H / 2 + 0.6);
      add(scene, GEO.cyl, pillar, [x, 0.4, z], [0.13, 0.8, 0.13]).castShadow = true;
      add(scene, GEO.cyl, metal, [x, 0.86, z], [0.22, 0.12, 0.22]);
      const f = sprite(pal.fire, 0.9, 1);
      f.position.set(x, 1.15, z);
      scene.add(f);
      flames.push(f);
      if (sz > 0) {
        const l = new T.PointLight(0xff9a3c, 0.9, 7, 2);
        l.position.set(x, 1.4, z);
        scene.add(l);
        f.userData.light = l;
      }
    }

    const pos = new Float32Array(260 * 3);
    for (let n = 0; n < 260; n++) {
      pos[n * 3] = (Math.random() - 0.5) * 30;
      pos[n * 3 + 1] = Math.random() * 9 - 1;
      pos[n * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    motes = new T.Points(pg, new T.PointsMaterial({ map: TEX.glow, color: 0x9fd8ff, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(motes);

    for (let i = 0; i < N; i++) {
      const m = new T.Mesh(GEO.tile, mat(pal.slate, { map: TEX.stone, bumpMap: TEX.stone, bumpScale: 0.025, roughness: 0.8 }));
      m.position.set(wx(i), 0, wz(i));
      m.rotation.y = Math.floor(jit(i + 5) * 4) * Math.PI / 2;
      m.scale.y = H_EMPTY;
      m.castShadow = m.receiveShadow = true;
      m.userData.i = i;
      scene.add(m);
      tileMeshes.push(m);
      const rune = add(scene, GEO.plane, glowMat(pal.white, 0, { map: TEX.rune }), [wx(i), 0, wz(i)], 0.8);
      rune.visible = false;
      tiles.push({ mesh: m, rune, h: H_EMPTY, color: pal.slate, em: 0, metal: 0.05, strong: false, vy: 0 });
    }
    actors = new T.Group(); overlay = new T.Group();
    scene.add(actors, overlay);
  }

  // ---------- papan ----------
  function tileLook(c, i) {
    if (c.owner < 0) return { h: H_EMPTY + jit(i) * 0.05, color: pal.slate.clone().multiplyScalar(0.8 + jit(i + 3) * 0.4), em: 0, metal: 0.05, strong: false };
    const pc = pal.p[c.owner];
    if (c.castle >= 0) return { h: H_OWN, color: pc.clone().lerp(pal.rock, 0.5), em: 0, metal: 0.05, strong: false };
    if (c.hp > 1) return { h: H_STRONG, color: pc, em: 0.2, metal: 0.35, strong: true };
    return { h: H_OWN, color: pc.clone().lerp(pal.rock, 0.22), em: 0.02, metal: 0.05, strong: false };
  }
  const top = (i) => tiles[i].h;
  const cellPos = (i, y) => V3(wx(i), y == null ? top(i) : y, wz(i));

  function heroPos(i) {
    const c = S.cells[i];
    // di kastel: berdiri di atas tembok gerbang depan agar tidak tertutup menara
    if (c.castle >= 0) return cellPos(i, top(i) + 0.44).add(V3(0, 0, 0.43));
    return cellPos(i, top(i) + (c.cannon ? 0.3 : 0));
  }

  function bfs(from, to, owner) {
    if (from < 0 || from === to) return null;
    const prev = new Int16Array(N).fill(-1), q = [from];
    prev[from] = from;
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      if (u === to) break;
      const x = u % W, y = (u / W) | 0;
      for (const [dx, dy] of E.DIRS) {
        const nx = x + dx, ny = y + dy, v = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[v] >= 0 || !E.stepCost(S, owner, v)) continue;
        prev[v] = u; q.push(v);
      }
    }
    if (prev[to] < 0) return null;
    const path = [];
    for (let u = to; u !== from; u = prev[u]) path.unshift(u);
    return path.length <= 14 ? path : null;
  }

  const EMPTY_VIEW = () => ({ pi: 0, human: false, hover: -1, sel: -1, ghost: new Map(), rays: new Map(), targets: new Set(), dist: null, path: [] });

  function reset(state) {
    S = state;
    clear(actors); clear(overlay);
    for (const p of parts) if (p.obj.parent) p.obj.parent.remove(p.obj);
    parts.length = 0;
    cannons.clear(); pickups.clear();
    el.querySelectorAll('.floater').forEach((f) => f.remove());
    castles = []; heroes = []; princesses = [];
    S.players.forEach((p, k) => {
      castles.push(buildCastle(k)); actors.add(castles[k]);
      heroes.push(buildHero(k, p.cls)); actors.add(heroes[k]);
      princesses.push(buildPrincess(k)); actors.add(princesses[k]);
    });
    S.cells.forEach((c, i) => {
      const look = tileLook(c, i), t = tiles[i];
      Object.assign(t, look);
      t.mesh.scale.y = look.h; t.mesh.position.y = 0; t.vy = 0;
      t.mesh.material.color.copy(look.color);
    });
    sync(S, EMPTY_VIEW());
    heroes.forEach((g) => { g.position.copy(g.userData.rest); g.userData.queue = []; g.userData.seg = null; });
    princesses.forEach((g) => g.position.copy(g.userData.target));
    Object.assign(cam, { az: 0, azT: 0, zoom: 1.12, zoomT: 1, spin: false, shake: 0, px: 0, pz: 0, pxT: 0, pzT: 0 });
    cam.distT = fit(0);
    cam.distT = fit(0);
  }

  function sync(state, view) {
    S = state; V = view;
    S.cells.forEach((c, i) => {
      Object.assign(tiles[i], tileLook(c, i));
      if (c.cannon && !cannons.has(i)) {
        const g = buildCannon(c.owner);
        cannons.set(i, g); actors.add(g);
      } else if (!c.cannon && cannons.has(i)) { actors.remove(cannons.get(i)); cannons.delete(i); }
      if (c.cannon) {
        const g = cannons.get(i);
        g.position.copy(cellPos(i));
        g.userData.ready = !c.fired && c.owner === S.turn && S.phase === 'action';
      }
      if (c.pickup && !pickups.has(i)) {
        const g = buildPickup();
        g.position.copy(cellPos(i, 0.55));
        pickups.set(i, g); actors.add(g);
      } else if (!c.pickup && pickups.has(i)) { actors.remove(pickups.get(i)); pickups.delete(i); }
    });

    S.players.forEach((p, k) => {
      const u = heroes[k].userData, cell = p.hy * W + p.hx;
      const stun = p.stun > 0 || (k === S.turn && p.stunned && S.phase === 'action');
      if (stun && !u.stun && u.cell >= 0) floater(heroes[k].position, 'KO!', 'bad');
      u.rest.copy(heroPos(cell));
      if (cell !== u.cell) {
        const path = bfs(u.cell, cell, k);
        if (path) for (const c of path) u.queue.push({ pos: heroPos(c), dur: 0.15, hop: 0.2 });
        else if (u.cell >= 0) u.queue.push({ pos: u.rest.clone(), dur: 0.6, hop: 2.4 });
        u.cell = cell;
      }
      u.stun = stun;
      u.me = k === S.turn && S.phase === 'action';
    });
    S.princess.forEach((pr, k) => {
      const u = princesses[k].userData;
      if (pr.st === 'carried' && u.mode !== 'carried') floater(princesses[k].position, 'DICULIK!', 'warn');
      u.mode = pr.st;
      u.by = S.players.findIndex((p) => p.carrying === k);
      if (pr.st === 'home') u.target.copy(castles[k].position).add(V3(0, 1.16, -0.1));
      else if (pr.st === 'dropped') u.target.copy(cellPos(pr.y * W + pr.x));
    });
    drawOverlay();
  }

  function drawOverlay() {
    clear(overlay);
    const own = (m) => { m.userData.own = true; return m; };
    const flat = (i, color, opacity, tex, pulse) => {
      const m = own(add(overlay, GEO.plane, glowMat(color, opacity, tex ? { map: tex } : null), [wx(i), top(i) + 0.03, wz(i)]));
      m.userData.pulse = pulse ? opacity : 0;
      return m;
    };
    const onPath = new Set(V.path);
    if (V.dist) for (let i = 0; i < N; i++) {
      if (V.dist[i] <= 0) continue;
      const hot = onPath.has(i);
      const m = own(add(overlay, GEO.plane, glowMat(hot ? pal.cyan : pal.white, hot ? 1 : 0.5, { map: TEX.glow }), [wx(i), top(i) + 0.03, wz(i)], hot ? 0.8 : 0.45));
      m.userData.pulse = hot ? 1 : 0;
    }
    if (V.path.length) {
      const e = V.path[V.path.length - 1];
      own(add(overlay, GEO.ring, glowMat(pal.cyan, 1), [wx(e), top(e) + 0.06, wz(e)], 1.05)).userData.pulse = 1;
    }
    V.ghost.forEach((ok, i) => {
      const color = ok ? pal.p[V.pi] : pal.red;
      const m = own(add(overlay, GEO.tile, new T.MeshStandardMaterial({ color, transparent: true, opacity: ok ? 0.85 : 0.5, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 }), [wx(i), 1.0, wz(i)]));
      m.scale.y = H_OWN;
      m.userData.bob = 1.0;
      flat(i, color, ok ? 0.5 : 0.65, TEX.bracket, true);
    });
    V.targets.forEach((i) => flat(i, pal.cyan, 0.42, null, true));
    (V.tips || []).forEach((i) => {
      flat(i, pal.gold, 0.9, TEX.bracket, true);
      own(add(overlay, GEO.ring, glowMat(pal.gold, 1), [wx(i), top(i) + 0.08, wz(i)], 1)).userData.pulse = 1;
    });
    if (V.danger >= 0) own(add(overlay, GEO.ring, glowMat(pal.red, 1), [wx(V.danger), top(V.danger) + 0.09, wz(V.danger)], 1.35)).userData.pulse = 1;
    V.rays.forEach((isHit, i) => flat(i, isHit ? pal.red : pal.cyan, isHit ? 0.85 : 0.3, isHit ? TEX.bracket : null, isHit));
    if (V.sel >= 0) own(add(overlay, GEO.ring, glowMat(pal.white, 1), [wx(V.sel), top(V.sel) + 0.07, wz(V.sel)], 1.4)).userData.pulse = 1;
    if (V.human && V.hover >= 0 && !V.ghost.size) flat(V.hover, pal.white, 0.6, TEX.bracket, false);
  }

  // ---------- efek ----------
  function addPart(obj, dur, delay, update, done) {
    obj.visible = false;
    scene.add(obj);
    parts.push({ obj, t: -delay, dur, update, done });
  }
  const later = (delay, fn) => addPart(new T.Object3D(), 0.001, delay, () => {}, fn);

  function floater(pos, text, cls) {
    const v = pos.clone().add(V3(0, 1.1, 0)).project(camera);
    const d = document.createElement('div');
    d.className = 'floater ' + (cls || '');
    d.textContent = text;
    d.style.left = ((v.x + 1) / 2 * 100) + '%';
    d.style.top = ((1 - v.y) / 2 * 100) + '%';
    el.appendChild(d);
    setTimeout(() => d.remove(), 1500);
  }

  function smoke(at, delay, n, spread) {
    for (let k = 0; k < n; k++) {
      const sp = sprite(pal.smoke, 0.5, 0.5, false);
      const dx = (Math.random() - 0.5) * spread, dz = (Math.random() - 0.5) * spread, up = 0.6 + Math.random() * 0.9;
      addPart(sp, 0.9 + Math.random() * 0.4, delay + k * 0.03, (q, t) => {
        sp.position.set(at.x + dx * q, at.y + up * t, at.z + dz * q);
        sp.scale.setScalar(0.4 + q * 1.3);
        sp.material.opacity = 0.45 * (1 - q);
      });
    }
  }

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const shake = (v) => { if (!calm.matches) cam.shake = Math.max(cam.shake, v); };

  function boom(i, delay, color) {
    const at = cellPos(i, top(i) + 0.3);
    const flash = sprite(pal.gold, 1, 1);
    flash.position.copy(at);
    addPart(flash, 0.35, delay, (q) => { flash.scale.setScalar(0.8 + q * 4.5); flash.material.opacity = 1 - q; });
    const wave = new T.Mesh(GEO.wave, glowMat(pal.fire, 1, { side: T.DoubleSide }));
    wave.position.copy(cellPos(i, top(i) + 0.08));
    addPart(wave, 0.5, delay, (q) => { wave.scale.setScalar(1 + q * 4); wave.material.opacity = 1 - q; });
    for (let n = 0; n < 11; n++) {
      const hot = n % 3 === 0;
      const chip = new T.Mesh(GEO.chip, mat(hot ? pal.gold : (color || pal.slate), { emissive: pal.fire, emissiveIntensity: hot ? 0.8 : 0.1 }));
      const a = Math.random() * Math.PI * 2, sp = 1.3 + Math.random() * 2.4, up = 3 + Math.random() * 2.5, sz = 0.6 + Math.random() * 0.9;
      addPart(chip, 0.8, delay, (q, t) => {
        chip.position.set(at.x + Math.cos(a) * sp * t, Math.max(0.05, at.y + up * t - 7 * t * t), at.z + Math.sin(a) * sp * t);
        chip.rotation.set(t * 9, t * 7, 0);
        chip.scale.setScalar(sz * (1 - q * 0.7));
      });
    }
    smoke(at, delay + 0.05, 4, 1.2);
    later(delay, () => shake(0.1));
  }

  function fx(list) {
    let delay = 0;
    for (const f of list) {
      if (f.t === 'shot') {
        const g = cannons.get(f.from), a = cellPos(f.from, top(f.from) + 0.3);
        if (g) g.userData.kick = 1;
        const mf = sprite(pal.fire, 1.6, 1);
        mf.position.copy(a);
        addPart(mf, 0.18, 0, (q) => { mf.scale.setScalar(1.6 - q); mf.material.opacity = 1 - q; });
        smoke(a, 0, 2, 0.6);
        if (!f.cells.length) continue;
        const b = cellPos(f.cells[f.cells.length - 1], 0.6);
        const ball = new T.Mesh(GEO.ball, new T.MeshBasicMaterial({ color: pal.gold, toneMapped: false }));
        ball.add(sprite(pal.fire, 9, 0.9));
        delay = Math.max(0.12, f.cells.length * 0.035);
        addPart(ball, delay, 0, (q) => ball.position.lerpVectors(a, b, q));
      } else if (f.t === 'boom') {
        f.cells.forEach((i) => boom(i, delay));
      } else if (f.t === 'drop') {
        f.cells.forEach((i, n) => {
          const tl = tiles[i];
          tl.mesh.scale.y = tl.h;
          tl.mesh.material.color.copy(tl.color);
          tl.mesh.position.y = 6 + (n % 4) * 0.5;
          tl.vy = 0;
        });
        delay = Math.max(delay, 0.6);
      } else if (f.t === 'clash') {
        f.cells.forEach((i, n) => {
          f.owners[n].forEach((o, j) => {
            const m = new T.Mesh(GEO.tile, mat(pal.p[o]));
            m.scale.y = H_OWN;
            addPart(m, 0.5, 0, (q) => m.position.set(wx(i), (1 - q * q) * (6 + j * 0.7) + H_EMPTY + j * 0.12, wz(i)));
          });
          boom(i, 0.5, pal.p[f.owners[n][0]]);
        });
        later(0.5, () => floater(cellPos(f.cells[0], 0.4), 'TABRAKAN!', 'bad'));
        delay = Math.max(delay, 0.6);
      } else if (f.t === 'jurus') {
        const col = pal.p[f.pi], hp = heroes[f.pi].position.clone();
        for (const [d, r] of [[0, 7], [0.12, 5], [0.24, 3]]) {
          const w = new T.Mesh(GEO.wave, glowMat(col, 1, { side: T.DoubleSide }));
          w.position.copy(hp).y += 0.1;
          addPart(w, 0.7, d, (q) => { w.scale.setScalar(1 + q * r); w.material.opacity = 1 - q; });
        }
        f.cells.forEach((i, n) => {
          const from = f.cls === 'mage' ? 9 : 0, at = cellPos(i, top(i) + 0.2), m = sprite(f.cls === 'mage' ? pal.fire : col, 1.4, 1);
          addPart(m, 0.6, n * 0.05, (q) => { m.position.set(at.x + (from ? (1 - q) * 3 : 0), at.y + (from ? (1 - q) * from : q * 1.8), at.z); m.material.opacity = from ? 1 : 1 - q; });
        });
        delay = Math.max(delay, 0.6);
      } else if (f.t === 'combo' || f.t === 'spawn') {
        const color = f.t === 'combo' ? pal.white : pal.cyan;
        f.cells.forEach((i, n) => {
          const at = cellPos(i, H_STRONG + 0.04);
          const m = new T.Mesh(GEO.plane, glowMat(color, 1));
          addPart(m, 0.8, delay + n * 0.05, (q) => { m.position.set(at.x, at.y + q * 0.8, at.z); m.material.opacity = 1 - q; });
          const sp = sprite(pal.gold, 0.5, 1);
          addPart(sp, 0.9, delay + n * 0.05, (q) => { sp.position.set(at.x, at.y + q * 1.6, at.z); sp.material.opacity = 1 - q; });
        });
        if (f.t === 'combo') {
          const mid = f.cells[f.cells.length >> 1];
          later(delay, () => floater(cellPos(mid, 0.5), 'KOMBO ×' + f.cells.length, 'good'));
        }
      }
    }
  }

  function celebrate(k) {
    const at = castles[k].position;
    for (let n = 0; n < 140; n++) {
      const chip = new T.Mesh(GEO.chip, new T.MeshBasicMaterial({ color: pal.p[n % 4], toneMapped: false }));
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3.5, up = 5 + Math.random() * 5;
      addPart(chip, 3.2, Math.random() * 0.8, (q, t) => {
        chip.position.set(at.x + Math.cos(a) * sp * t, Math.max(0.1, 1.2 + up * t - 3.2 * t * t), at.z + Math.sin(a) * sp * t);
        chip.rotation.set(t * 6, t * 5, t * 3);
        chip.scale.setScalar(1.3 * (1 - q * 0.5));
      });
    }
  }

  // ---------- kamera ----------
  let margin = null;
  function placeCamera(az, dist, sx, sy, px = 0, pz = 0) {
    const bz = margin && !margin.side ? 0 : 1.5;   // ponsel tegak: arena tepat di tengah ruang kosong
    const ce = Math.cos(cam.el), se = Math.sin(cam.el);
    camera.position.set(Math.sin(az) * ce * dist + sx + px, se * dist + sy, Math.cos(az) * ce * dist + bz + pz);
    camera.lookAt(sx * 0.5 + px, 0, bz + pz);
  }
  // Cari jarak kamera terdekat yang masih memuat seluruh pulau, menyisakan ruang HUD atas/bawah.
  // margin (piksel) dipakai bila HUD pindah ke sisi layar, mis. ponsel mendatar.
  function frame(m) {
    margin = m;
    if (camera) center();
    if (camera) cam.dist = cam.distT = fit(cam.azT);
  }
  // Pusatkan arena di ruang kosong antara HUD atas dan bawah.
  function center() {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    if (margin) camera.setViewOffset(w, h, 0, (margin.bottom - margin.top) / 2, w, h);
    else camera.clearViewOffset();
  }
  function fit(az) {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    const el0 = cam.el;
    cam.el = cam.elT;   // ukur untuk sudut tujuan, bukan sudut di tengah transisi
    const done = (d) => { cam.el = el0; return d; };
    const side = margin ? 2 * margin.side / w : 0, hi = margin ? 1 - 2 * margin.top / h : 0.8, lo = margin ? -1 + 2 * margin.bottom / h : -0.6;
    const pts = [];
    for (const sx of [-1, 1]) {
      pts.push([sx * (W / 2 + 0.9), 0, H / 2 + 0.9, 0.96], [sx * (W / 2 + 0.9), 0, -H / 2 - 0.9, 0.88], [sx * W / 2, 2, -H / 2, 0.88]);
    }
    for (let d = 10; d < 90; d += 0.5) {
      placeCamera(az, d, 0, 0);
      camera.updateMatrixWorld();
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      let ok = true;
      for (const [x, y, z, lim] of pts) {
        const v = V3(x, y, z).project(camera);
        // |z| > 1 = titik di belakang kamera; proyeksinya terbalik dan bisa lolos secara keliru
        if (Math.abs(v.z) > 1 || Math.abs(v.x) > lim - side || v.y > hi || v.y < lo) { ok = false; break; }
      }
      if (ok) return done(d);
    }
    return done(90);
  }

  // ---------- loop ----------
  function tick() {
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, k = Math.min(1, dt * 11);
    if (!S) return;

    for (const tl of tiles) {
      const m = tl.mesh, mt = m.material;
      m.scale.y += (tl.h - m.scale.y) * k;
      if (m.position.y > 0) {
        tl.vy += dt * 42;
        m.position.y -= tl.vy * dt;
        if (m.position.y <= 0) {
          m.position.y = 0; tl.vy = 0;
          m.scale.y = tl.h * 0.55;
          shake(0.025);
          smoke(V3(m.position.x, tl.h, m.position.z), 0, 1, 0.8);
        }
      }
      mt.color.lerp(tl.color, k);
      mt.emissive.copy(mt.color);
      mt.emissiveIntensity += (tl.em - mt.emissiveIntensity) * k;
      mt.metalness += (tl.metal - mt.metalness) * k;
      const ro = tl.rune.material;
      ro.opacity += ((tl.strong ? 0.55 + Math.sin(t * 2 + m.position.x) * 0.2 : 0) - ro.opacity) * k;
      tl.rune.visible = ro.opacity > 0.02;
      if (tl.rune.visible) { tl.rune.position.y = m.position.y + m.scale.y + 0.012; ro.color.copy(tl.color).lerp(pal.white, 0.5); }
    }

    heroes.forEach((g, idx) => {
      const u = g.userData;
      if (!u.seg && u.queue.length) {
        const nx = u.queue.shift();
        u.seg = { a: g.position.clone(), b: nx.pos, t: 0, dur: nx.dur, hop: nx.hop };
        const dx = nx.pos.x - g.position.x, dz = nx.pos.z - g.position.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.01) u.face = Math.atan2(dx, dz);
      }
      if (u.seg) {
        const s = u.seg;
        s.t += dt;
        const q = Math.min(1, s.t / s.dur);
        g.position.lerpVectors(s.a, s.b, q);
        g.position.y += Math.sin(q * Math.PI) * s.hop;
        if (q >= 1) u.seg = null;
      } else {
        g.position.lerp(u.rest, Math.min(1, dt * 10));
        u.face = 0;
      }
      const walking = !!u.seg && u.seg.hop < 1;
      let d = u.face - u.fig.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      u.fig.rotation.y += d * Math.min(1, dt * 14);
      u.legs[0].rotation.x = walking ? Math.sin(t * 26) * 0.7 : 0;
      u.legs[1].rotation.x = walking ? -Math.sin(t * 26) * 0.7 : 0;
      u.fig.position.y = u.stun ? 0.14 : (u.me && !u.seg ? Math.abs(Math.sin(t * 4 + idx)) * 0.07 : Math.sin(t * 2 + idx) * 0.012);
      u.fig.rotation.z += ((u.stun ? 1.4 : 0) - u.fig.rotation.z) * k;
      u.ring.visible = u.halo.visible = u.me;
      u.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
      u.halo.material.opacity = 0.28 + Math.sin(t * 5) * 0.1;
      u.stars.visible = u.stun;
      u.stars.rotation.y = t * 5;
      u.bodyMat.color.lerp(u.stun ? pal.stun : u.color, k);
    });

    princesses.forEach((g, idx) => {
      const u = g.userData;
      if (u.mode === 'carried' && u.by >= 0) u.target.copy(heroes[u.by].position).add(V3(0, 1.12, 0));
      g.position.lerp(u.target, Math.min(1, dt * 12));
      if (u.mode === 'dropped') g.position.y += Math.abs(Math.sin(t * 6)) * 0.012;
      g.rotation.y = u.mode === 'home' ? Math.sin(t * 0.8 + idx) * 0.4 : u.mode === 'carried' ? Math.sin(t * 9) * 0.25 : t * 2;
      u.beam.visible = u.mode === 'dropped';
      u.beam.material.opacity = 0.5 + Math.sin(t * 6) * 0.3;
    });

    castles.forEach((g) => { g.userData.flag.rotation.y = Math.sin(t * 3 + g.userData.seed) * 0.45; });
    cannons.forEach((g) => {
      const u = g.userData;
      u.grow += (1 - u.grow) * k;
      u.kick *= Math.max(0, 1 - dt * 7);
      g.scale.setScalar(u.grow);
      u.body.scale.set(1 + u.kick * 0.35, 1 - u.kick * 0.3, 1 + u.kick * 0.35);
      u.ring.visible = !!u.ready;
      u.ring.material.opacity = 0.5 + Math.sin(t * 6) * 0.3;
    });
    pickups.forEach((g) => { g.userData.box.rotation.y = t * 1.5; g.userData.box.position.y = Math.sin(t * 2.5) * 0.07; });
    flames.forEach((f, n) => {
      const fl = 0.85 + Math.sin(t * 13 + n * 2) * 0.1 + Math.sin(t * 29 + n) * 0.08;
      f.scale.set(0.9 * fl, 1.3 * fl, 1);
      if (f.userData.light) f.userData.light.intensity = 0.9 * fl;
    });
    rocks.forEach((m) => { m.position.y = m.userData.y + Math.sin(t * 0.5 + m.userData.s) * 0.35; m.rotation.y = t * 0.05 + m.userData.s; });
    motes.rotation.y = t * 0.02;
    motes.position.y = Math.sin(t * 0.3) * 0.3;
    for (const o of overlay.children) {
      if (o.userData.pulse) o.material.opacity = o.userData.pulse * (0.65 + Math.sin(t * 6) * 0.35);
      if (o.userData.bob) o.position.y = o.userData.bob + Math.sin(t * 4) * 0.08;
    }

    for (let n = parts.length - 1; n >= 0; n--) {
      const p = parts[n];
      p.t += dt;
      if (p.t < 0) continue;
      if (p.t >= p.dur) {
        if (p.obj.parent) p.obj.parent.remove(p.obj);
        parts.splice(n, 1);
        if (p.done) p.done();
        continue;
      }
      p.obj.visible = true;
      p.update(p.t / p.dur, p.t);
    }

    if (cam.spin) cam.azT += dt * 0.22;
    cam.az += (cam.azT - cam.az) * Math.min(1, dt * 3);
    cam.zoom += (cam.zoomT - cam.zoom) * Math.min(1, dt * 3);
    cam.dist += (cam.distT - cam.dist) * Math.min(1, dt * 3);
    cam.el += (cam.elT - cam.el) * Math.min(1, dt * 4);
    cam.px += (cam.pxT - cam.px) * Math.min(1, dt * 12);
    cam.pz += (cam.pzT - cam.pz) * Math.min(1, dt * 12);
    cam.shake *= Math.max(0, 1 - dt * 6);
    placeCamera(cam.az, cam.dist * cam.zoom, (Math.random() - 0.5) * cam.shake, (Math.random() - 0.5) * cam.shake, cam.px, cam.pz);
    renderer.render(scene, camera);
  }

  // ---------- init ----------
  function pick(ev) {
    const r = el.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    camera.updateMatrixWorld();
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(tileMeshes)[0];
    return hit ? hit.object.userData.i : -1;
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    center();
    cam.dist = cam.distT = fit(cam.azT);
  }
  // Tampak atas: kamera tegak lurus di atas arena, tanpa putaran.
  function setTop(on, snap) {
    cam.top = !!on;
    cam.elT = on ? 1.5 : 0.93;
    if (snap) cam.el = cam.elT;
    if (on) { cam.spin = false; cam.azT = 0; }
    cam.distT = fit(cam.azT);
  }
  function orbit(dir) {
    if (cam.top) return;
    cam.spin = false;
    cam.azT = Math.max(-1.2, Math.min(1.2, cam.azT + dir * 0.3));
    cam.distT = fit(cam.azT);
  }
  function setZoom(z) { cam.zoomT = Math.max(0.4, Math.min(1.5, z)); clampPan(); }
  function zoom(dir) { setZoom(cam.zoomT + dir * 0.1); }
  // Geser arena hanya saat diperbesar; makin dekat, makin jauh boleh bergeser.
  function clampPan() {
    const m = Math.max(0, 1 - cam.zoomT), mx = W / 2 * m * 1.3, mz = H / 2 * m * 1.6;
    cam.pxT = Math.max(-mx, Math.min(mx, cam.pxT));
    cam.pzT = Math.max(-mz, Math.min(mz, cam.pzT));
  }
  function pan(dx, dy) {
    const k = cam.dist * cam.zoom * 0.536 / el.clientHeight;   // satuan dunia per piksel (fov 30°)
    const ca = Math.cos(cam.az), sa = Math.sin(cam.az), fy = dy / Math.sin(cam.el);
    cam.pxT += (-ca * dx - sa * fy) * k;
    cam.pzT += (sa * dx - ca * fy) * k;
    clampPan();
  }

  // Gestur sentuh: geser = putar kamera (atau geser arena saat diperbesar), cubit = zoom.
  const fingers = new Map();
  let dragged = false, pinch = null;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  function fingerDown(ev) {
    fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY });
    if (fingers.size === 1) dragged = false;
    else { dragged = true; pinch = { d: spread(), zoom: cam.zoomT }; }
  }
  function fingerMove(ev) {
    const f = fingers.get(ev.pointerId);
    if (!f) return;
    const dx = ev.clientX - f.x, dy = ev.clientY - f.y;
    if (fingers.size === 1 && !dragged && Math.hypot(ev.clientX - f.sx, ev.clientY - f.sy) < 10) return;
    f.x = ev.clientX; f.y = ev.clientY;
    dragged = true;
    if (fingers.size >= 2) {
      if (pinch) setZoom(pinch.zoom * pinch.d / spread());
      if (cam.zoomT < 0.98) pan(dx / 2, dy / 2);
      else if (!cam.top) { cam.azT = Math.max(-1.2, Math.min(1.2, cam.azT - dx * 0.003)); cam.distT = fit(cam.azT); }
    } else if (cb.drag && cb.drag(() => pick({ clientX: ev.clientX, clientY: ev.clientY - 52 }))) return;   // sedikit di atas jari supaya terlihat
    else if (cam.zoomT < 0.98) pan(dx, dy);
  }
  function fingerUp(ev) {
    fingers.delete(ev.pointerId);
    pinch = null;
  }

  function init(container, callbacks) {
    el = container; cb = callbacks;
    makeTextures(); makeGeometry();
    renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(30, 1.5, 0.1, 200);
    buildWorld();

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (ev) => { cb.touch(ev.pointerType === 'touch'); if (ev.pointerType === 'touch') fingerDown(ev); else dragged = false; });
    dom.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'touch') cb.hover(pick(ev)); else fingerMove(ev); });
    dom.addEventListener('pointerup', fingerUp);
    dom.addEventListener('pointercancel', fingerUp);
    dom.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'touch') { cb.hover(-1); } });
    dom.addEventListener('click', (ev) => {
      if (dragged) { dragged = false; return; }   // akhir gestur kamera, bukan ketukan
      const i = pick(ev);
      if (i >= 0) cb.click(i);
    });
    dom.addEventListener('contextmenu', (ev) => { ev.preventDefault(); cb.context(); });
    dom.addEventListener('wheel', (ev) => { ev.preventDefault(); setZoom(cam.zoomT + Math.max(-0.1, Math.min(0.1, ev.deltaY * 0.001))); }, { passive: false });
    new ResizeObserver(resize).observe(el);
    resize();
    tick();
  }

  window.Board3D = { cameraPos: () => camera.position.toArray(), init, reset, sync, fx, celebrate, orbit, zoom, frame, setTop };
})();
