// DSM Reset Arena — aturan permainan + AI. Tanpa DOM, bisa dijalankan di Node untuk uji.
(function (root) {
  'use strict';

  const W = 15, H = 11, N = W * H;
  const CASTLES = [[1, 1], [13, 9], [13, 1], [1, 9]];   // 3-4 pemain: di pojok
  const DUEL = [[2, 5], [12, 5]];                      // 2 pemain: berhadapan, lebih dekat
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const INF = 1e9;

  const CLASSES = {
    builder: { name: 'Tukang', desc: 'Kombo cukup 4 petak sebaris (normal 5).' },
    runner: { name: 'Pelari', desc: '7 langkah per giliran (normal 5), 6 saat menggendong putri (normal 4).' },
    gunner: { name: 'Artileri', desc: 'Mulai dengan 2 meriam.' },
    mage: { name: 'Penyihir', desc: 'Mulai dengan Teleport dan Bom.' }
  };

  const ITEMS = {
    cannon: { name: 'Meriam', w: 3 },
    bomb: { name: 'Bom', w: 2 },
    tele: { name: 'Teleport', w: 2 },
    dash: { name: 'Sprint', w: 2 },
    block: { name: 'Balok ekstra', w: 2 }
  };
  const ITEM_KEYS = Object.keys(ITEMS);

  // Jurus kelas: terisi tiap ronde, saat kombo, saat kena KO, dan saat putri diculik.
  const JURUS = {
    builder: { name: 'Benteng', desc: 'Petakmu di sekitar pahlawan dan kastel jadi petak kuat.' },
    runner: { name: 'Kilat', desc: '+3 langkah dan bisa menyeberangi petak kosong giliran ini.' },
    gunner: { name: 'Rentetan', desc: 'Semua meriam terisi lagi, plus 1 meriam baru.' },
    mage: { name: 'Meteor', desc: 'Menjatuhkan 5 meteor ke petak lawan.' }
  };
  // Angka penyetel; disetel lewat simulasi CPU lawan CPU (lihat README).
  const TUNE = { energy: 6, finalAt: 8, finalCost: 2, carry: 4, runnerCarry: 2, fort: 1, supply: 5, builderNeed: 4, lastRound: 20, pTile: 1, pGrab: 6, pKo: 3,
    // khusus 3-4 pemain: jarak antarkastel lebih dekat, jadi Pelari diredam dan Penyihir dikuatkan
    many: { runnerCarry: 0, runnerMp: 6, meteor: 12, tele: 2, finalAt: 10 } };

  const SHAPES = [
    { w: 3, c: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    { w: 3, c: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    { w: 3, c: [[0, 0], [1, 0], [2, 0], [1, 1]] },
    { w: 3, c: [[0, 0], [0, 1], [0, 2], [1, 2]] },
    { w: 3, c: [[1, 0], [1, 1], [1, 2], [0, 2]] },
    { w: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    { w: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    { w: 2, c: [[0, 0], [1, 0], [2, 0]] },
    { w: 2, c: [[0, 0], [0, 1], [1, 1]] },
    { w: 1, c: [[0, 0], [1, 0]] },
    { w: 1, c: [[0, 0]] }
  ];

  // ---------- util ----------
  function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function weighted(s, list, wOf) {
    let total = 0;
    for (const it of list) total += wOf(it);
    let r = rnd(s) * total;
    for (const it of list) { r -= wOf(it); if (r < 0) return it; }
    return list[list.length - 1];
  }
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const cidx = (s, k) => s.castles[k][1] * W + s.castles[k][0];
  const hidx = (p) => p.hy * W + p.hx;
  function nbs(i) {
    const x = i % W, y = (i / W) | 0, out = [];
    for (const [dx, dy] of DIRS) if (inb(x + dx, y + dy)) out.push((y + dy) * W + x + dx);
    return out;
  }
  const adjacent = (a, b) => Math.abs(a % W - b % W) + Math.abs(((a / W) | 0) - ((b / W) | 0)) === 1;

  function normalize(cells) {
    let mx = INF, my = INF;
    for (const [x, y] of cells) { mx = Math.min(mx, x); my = Math.min(my, y); }
    return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  const rotate = (cells) => normalize(cells.map(([x, y]) => [-y, x]));
  function rotations(cells) {
    const out = [], seen = new Set();
    let c = normalize(cells);
    for (let i = 0; i < 4; i++) {
      const k = JSON.stringify(c);
      if (!seen.has(k)) { seen.add(k); out.push(c); }
      c = rotate(c);
    }
    return out;
  }
  const randPiece = (s) => normalize(weighted(s, SHAPES, (o) => o.w).c);
  const randItem = (s) => weighted(s, ITEM_KEYS, (k) => ITEMS[k].w);

  function log(s, msg) {
    s.log.push(msg);
    if (s.log.length > 80) s.log.shift();
  }
  const pname = (s, i) => s.players[i].name;

  // ---------- setup ----------
  function newGame(cfg) {
    const s = {
      W, H, castles: cfg.players.length === 2 ? DUEL : CASTLES, seed: (cfg.seed == null ? (Math.random() * 2 ** 31) | 0 : cfg.seed),
      cells: [], players: [], princess: [],
      turn: 0, round: 0, phase: 'plan', mp: 0, piece: null, winner: -1,
      plans: [], planned: [], first: 0, acted: 0,
      finalAt: cfg.players.length > 2 ? TUNE.many.finalAt : TUNE.finalAt, lastRound: TUNE.lastRound, winBy: '', log: [], fx: []
    };
    for (let i = 0; i < N; i++) s.cells.push({ owner: -1, hp: 0, castle: -1, cannon: false, fired: false, pickup: null });
    cfg.players.forEach((pc, i) => {
      const [cx, cy] = s.castles[i];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = s.cells[(cy + dy) * W + cx + dx];
        c.owner = i; c.hp = 1;
      }
      s.cells[cidx(s, i)].castle = i;
      const inv = { cannon: 1, bomb: 0, tele: 0, dash: 0, block: 0 };
      if (pc.cls === 'gunner') inv.cannon = 2;
      if (pc.cls === 'mage') { inv.tele = cfg.players.length > 2 ? TUNE.many.tele : 1; inv.bomb = 1; }
      s.players.push({
        name: pc.name, cls: pc.cls, ai: !!pc.ai, lvl: pc.lvl == null ? 2 : pc.lvl, hx: cx, hy: cy,
        stun: 0, stunned: false, carrying: -1, many: cfg.players.length > 2, inv, queue: [], piece: null,
        energy: 0, glide: false, lazy: false, stat: { steps: 0, tiles: 0, combo: 0, ko: 0, grab: 0, jurus: 0 }
      });
      s.princess.push({ st: 'home', x: cx, y: cy });
    });
    for (const p of s.players) p.queue = [randPiece(s), randPiece(s)];
    beginRound(s);
    return s;
  }

  const carryMp = (p) => TUNE.carry + (p.cls === 'runner' ? (p.many ? TUNE.many : TUNE).runnerCarry : 0);
  function baseMp(p) { return p.cls === 'runner' ? (p.many ? TUNE.many.runnerMp : 7) : 5; }

  // Penjelasan kelas dan jurus; angkanya sedikit berbeda untuk 3-4 pemain.
  function describe(cls, many) {
    const M = TUNE.many;
    if (many && cls === 'runner') return { desc: `${M.runnerMp} langkah per giliran (normal 5).`, jurus: JURUS.runner.desc };
    if (many && cls === 'mage') return { desc: `Mulai dengan ${M.tele} Teleport dan 1 Bom.`, jurus: `Menjatuhkan ${M.meteor} meteor ke petak lawan.` };
    return { desc: CLASSES[cls].desc, jurus: JURUS[cls].desc };
  }

  const isFinal = (s) => s.round >= s.finalAt;
  function charge(s, pi, n) {
    const p = s.players[pi];
    p.energy = Math.min(TUNE.energy, p.energy + n);
  }

  function giveItem(s, pi, why) {
    const k = randItem(s);
    s.players[pi].inv[k]++;
    log(s, `${pname(s, pi)} mendapat ${ITEMS[k].name}${why ? ' (' + why + ')' : ''}.`);
    return k;
  }

  // Ronde: semua pemain memilih tempat balok (fase 'plan'), balok jatuh serentak,
  // lalu tiap pemain beraksi bergantian. Pemain pertama bergeser tiap ronde.
  function beginRound(s) {
    const n = s.players.length;
    s.round++;
    if (s.round === s.finalAt) {
      log(s, 'BABAK PENENTUAN! Pahlawan kini bisa menyeberangi petak kosong (2 langkah per petak).');
      s.fx.push({ t: 'final', cells: [] });
    }
    if (s.round > 1) for (let k = 0; k < n; k++) charge(s, k, 1);
    if (s.round > 1 && s.round % 2 === 0) spawnPickup(s);
    // pasokan makin sering di ronde akhir supaya permainan tidak buntu
    if (s.round > 1 && s.round % TUNE.supply === 0) {
      log(s, `Ronde ${s.round}: kiriman pasokan untuk semua pemain.`);
      for (let k = 0; k < n; k++) giveItem(s, k);
    }
    for (const p of s.players) { p.piece = p.queue.shift(); p.queue.push(randPiece(s)); }
    s.plans = s.players.map(() => null);
    s.planned = s.players.map((p) => {
      if (anyPlacement(s, p.piece)) return false;
      log(s, `${p.name} tidak punya tempat untuk balok.`);
      return true;
    });
    s.first = (s.round - 1) % n;
    s.acted = 0;
    s.phase = 'plan';
    advancePlan(s);
  }

  // s.turn selama fase 'plan' = pemain pertama yang belum memilih (dipakai mode lokal bergantian).
  function advancePlan(s) {
    const i = s.planned.indexOf(false);
    if (i < 0) return resolveDrop(s);
    s.turn = i;
    s.piece = s.players[i].piece;
  }

  function beginAction(s, i) {
    s.turn = i;
    const p = s.players[i];
    p.stunned = p.stun > 0;
    if (p.stunned) { p.stun--; log(s, `${p.name} masih pingsan — tidak bisa bergerak giliran ini.`); }
    s.mp = p.stunned ? 0 : (p.carrying >= 0 ? carryMp(p) : baseMp(p));
    p.glide = false;
    // CPU mudah/normal kadang lupa memakai meriam, item, dan jurus
    p.lazy = p.ai && p.lvl < 2 && rnd(s) < (p.lvl === 1 ? 0.35 : 0.7);
    for (const c of s.cells) if (c.owner === i) c.fired = false;
    s.piece = null;
    s.phase = 'action';
  }

  function spawnPickup(s) {
    let count = 0;
    const empty = [];
    s.cells.forEach((c, i) => { if (c.pickup) count++; else if (c.owner < 0) empty.push(i); });
    if (count >= 3 || !empty.length) return;
    const i = empty[(rnd(s) * empty.length) | 0];
    s.cells[i].pickup = randItem(s);
    s.fx.push({ t: 'spawn', cells: [i] });
  }

  // ---------- fase balok ----------
  function canPlace(s, cells, ox, oy) {
    for (const [x, y] of cells) {
      if (!inb(ox + x, oy + y)) return false;
      if (s.cells[(oy + y) * W + ox + x].owner >= 0) return false;
    }
    return true;
  }
  function anyPlacement(s, piece) {
    for (const r of rotations(piece))
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (canPlace(s, r, x, y)) return true;
    return false;
  }

  function comboNeed(p) { return p.cls === 'builder' ? TUNE.builderNeed : 5; }

  // Cari deret lurus petak biasa (hp 1) milik pi. apply=true: perkuat petaknya.
  function scanCombos(s, pi, apply) {
    const need = comboNeed(s.players[pi]), used = new Set(), runs = [];
    const ok = (i) => { const c = s.cells[i]; return c.owner === pi && c.hp === 1 && c.castle < 0 && !used.has(i); };
    const sweep = (outer, inner, at) => {
      for (let a = 0; a < outer; a++) {
        let run = [];
        for (let b = 0; b <= inner; b++) {
          if (b < inner && ok(at(a, b))) { run.push(at(a, b)); continue; }
          if (run.length >= need) { runs.push(run); run.forEach((i) => used.add(i)); }
          run = [];
        }
      }
    };
    sweep(H, W, (y, x) => y * W + x);
    sweep(W, H, (x, y) => y * W + x);
    if (apply) for (const run of runs) for (const i of run) s.cells[i].hp = 2;
    return runs;
  }

  function claim(s, pi, i) {
    const c = s.cells[i];
    c.owner = pi; c.hp = 1;
    s.players[pi].stat.tiles++;
    s.players.forEach((q, qi) => {   // hanya mungkin di petak kosong yang sedang diseberangi
      if (qi !== pi && hidx(q) === i) { log(s, `${q.name} tertimpa balok ${pname(s, pi)}!`); ko(s, qi, pi); }
    });
    takeCrate(s, pi, i);
  }
  function takeCrate(s, pi, i) {
    const c = s.cells[i];
    if (c.pickup) {
      s.players[pi].inv[c.pickup]++;
      log(s, `${pname(s, pi)} mengambil peti: ${ITEMS[c.pickup].name}.`);
      c.pickup = null;
    }
  }
  function applyCombos(s, pi) {
    for (const run of scanCombos(s, pi, true)) {
      giveItem(s, pi, `kombo ${run.length}`);
      charge(s, pi, 1);
      s.players[pi].stat.combo++;
      s.fx.push({ t: 'combo', cells: run });
    }
  }

  // Pilihan balok pemain pi; cells = null berarti melewatkan. Urutan memilih bebas (dipakai mode online).
  function planFor(s, pi, cells, ox, oy) {
    if (s.phase !== 'plan' || !(pi >= 0 && pi < s.players.length) || s.planned[pi]) return false;
    if (cells) {
      if (!canPlace(s, cells, ox, oy)) return false;
      s.plans[pi] = { cells, ox, oy };
    }
    s.planned[pi] = true;
    advancePlan(s);
    return true;
  }
  const plan = (s, cells, ox, oy) => planFor(s, s.turn, cells, ox, oy);

  // Semua balok jatuh bersamaan; petak yang ditimpa lebih dari satu pemain hancur.
  function resolveDrop(s) {
    const cover = new Map();
    s.plans.forEach((pl, pi) => {
      if (!pl) return;
      for (const [x, y] of pl.cells) {
        const i = (pl.oy + y) * W + pl.ox + x;
        if (!cover.has(i)) cover.set(i, []);
        cover.get(i).push(pi);
      }
    });
    const drop = [], clash = [], owners = [];
    cover.forEach((own, i) => {
      if (own.length > 1) { clash.push(i); owners.push(own); }
      else { claim(s, own[0], i); drop.push(i); }
    });
    if (drop.length) s.fx.push({ t: 'drop', cells: drop });
    if (clash.length) {
      s.fx.push({ t: 'clash', cells: clash, owners });
      log(s, `Balok bertabrakan — ${clash.length} petak hancur!`);
    }
    for (let pi = 0; pi < s.players.length; pi++) applyCombos(s, pi);
    beginAction(s, s.first);
  }

  // Balok ekstra (item) diletakkan sendirian di tengah fase aksi.
  function place(s, cells, ox, oy) {
    if (s.phase !== 'place' || !canPlace(s, cells, ox, oy)) return false;
    const pi = s.turn, idxs = cells.map(([x, y]) => (oy + y) * W + ox + x);
    for (const i of idxs) claim(s, pi, i);
    s.fx.push({ t: 'drop', cells: idxs });
    applyCombos(s, pi);
    s.piece = null;
    s.phase = 'action';
    return true;
  }

  function skipPlace(s) {
    if (s.phase === 'plan') return planFor(s, s.turn, null);
    if (s.phase !== 'place') return false;
    s.piece = null;
    s.phase = 'action';
    return true;
  }

  // ---------- pahlawan ----------
  // Ongkos menginjak petak i; 0 = tidak bisa. Petak kosong hanya bisa saat Babak Penentuan atau jurus Kilat.
  function stepCost(s, pi, i) {
    const c = s.cells[i];
    if (c.owner === pi) return 1;
    if (c.owner >= 0) return 0;
    const cost = s.players[pi].glide ? 1 : isFinal(s) ? TUNE.finalCost : 0;
    return cost && s.players.some((q, qi) => qi !== pi && hidx(q) === i) ? 0 : cost;
  }
  function reach(s, limit) {
    const pi = s.turn, p = s.players[pi];
    const dist = new Int16Array(N).fill(-1), prev = new Int16Array(N).fill(-1);
    const max = limit == null ? s.mp : limit, heap = new Heap(), start = hidx(p);
    dist[start] = 0;
    heap.push(0, start);
    while (heap.size) {
      const [d, u] = heap.pop();
      if (d > dist[u]) continue;
      for (const v of nbs(u)) {
        const c = stepCost(s, pi, v), nd = d + c;
        if (!c || nd > max || (dist[v] >= 0 && dist[v] <= nd)) continue;
        dist[v] = nd; prev[v] = u; heap.push(nd, v);
      }
    }
    return { dist, prev };
  }

  function win(s, pi, k) {
    s.princess[k].st = 'home';
    s.phase = 'over';
    s.winBy = 'putri';
    s.winner = pi;
    log(s, `${pname(s, pi)} membawa pulang Putri ${pname(s, k)} — MENANG!`);
  }

  function pickupAt(s, pi) {
    const p = s.players[pi];
    if (p.carrying >= 0) return false;
    for (let k = 0; k < s.princess.length; k++) {
      const pr = s.princess[k];
      if (k !== pi && pr.st === 'dropped' && pr.x === p.hx && pr.y === p.hy) {
        pr.st = 'carried'; p.carrying = k;
        s.mp = Math.min(s.mp, 2);
        log(s, `${p.name} memungut Putri ${pname(s, k)}!`);
        return true;
      }
    }
    return false;
  }

  function moveHero(s, x, y) {
    if (s.phase !== 'action' || !inb(x, y)) return false;
    const pi = s.turn, p = s.players[pi], t = y * W + x;
    const { dist, prev } = reach(s);
    if (dist[t] <= 0) return false;
    const path = [];
    for (let u = t; u !== hidx(p); u = prev[u]) path.unshift(u);
    for (const u of path) {
      s.mp -= stepCost(s, pi, u);
      p.hx = u % W; p.hy = (u / W) | 0;
      p.stat.steps++;
      takeCrate(s, pi, u);
      if (s.cells[u].castle === pi && p.carrying >= 0) { win(s, pi, p.carrying); p.carrying = -1; return true; }
      if (pickupAt(s, pi)) break;
    }
    return true;
  }

  function ko(s, qi, by) {
    const q = s.players[qi];
    charge(s, qi, 1);
    if (by != null && by !== qi) s.players[by].stat.ko++;
    s.fx.push({ t: 'ko', cells: [hidx(q)], q: qi });
    if (q.carrying >= 0) {
      const pr = s.princess[q.carrying];
      pr.st = 'dropped'; pr.x = q.hx; pr.y = q.hy;
      log(s, `Putri ${pname(s, q.carrying)} terlepas dari ${q.name}!`);
      q.carrying = -1;
    }
    [q.hx, q.hy] = s.castles[qi];
    q.stun = 1;
    log(s, `${q.name} KO — kembali ke kastel dan pingsan 1 giliran.`);
  }

  function bump(s, qi) {
    const pi = s.turn, p = s.players[pi], q = s.players[qi];
    if (!q || s.phase !== 'action' || qi === pi || s.mp < 2 || !adjacent(hidx(p), hidx(q))) return false;
    s.mp -= 2;
    log(s, `${p.name} menghajar ${q.name}!`);
    s.fx.push({ t: 'boom', cells: [hidx(q)] });
    ko(s, qi, pi);
    return true;
  }

  function grab(s, k) {
    const pi = s.turn, p = s.players[pi];
    if (s.phase !== 'action' || !s.princess[k] || k === pi || p.carrying >= 0 || s.mp < 1) return false;
    if (s.princess[k].st !== 'home' || !adjacent(hidx(p), cidx(s, k))) return false;
    s.princess[k].st = 'carried';
    p.carrying = k;
    s.mp = Math.min(s.mp - 1, 2);
    p.stat.grab++;
    charge(s, k, 1);
    s.fx.push({ t: 'grab', cells: [cidx(s, k)], k });
    log(s, `${p.name} menculik Putri ${pname(s, k)}!`);
    return true;
  }

  function rescue(s) {
    const pi = s.turn, p = s.players[pi], pr = s.princess[pi];
    if (s.phase !== 'action' || pr.st !== 'dropped' || s.mp < 1) return false;
    if (!adjacent(hidx(p), pr.y * W + pr.x)) return false;
    s.mp--;
    pr.st = 'home'; [pr.x, pr.y] = s.castles[pi];
    log(s, `${p.name} menyelamatkan putrinya — ia kembali ke kastel.`);
    return true;
  }

  // ---------- meriam & item ----------
  function hit(s, i) {
    const c = s.cells[i];
    s.players.forEach((q, qi) => { if (hidx(q) === i && c.castle < 0) ko(s, qi, s.turn); });
    c.cannon = false;
    c.hp--;
    if (c.hp <= 0) {
      c.owner = -1; c.hp = 0; c.fired = false;
      s.princess.forEach((pr, k) => {
        if (pr.st === 'dropped' && pr.y * W + pr.x === i) {
          pr.st = 'home'; [pr.x, pr.y] = s.castles[k];
          log(s, `Putri ${pname(s, k)} lari pulang ke kastelnya.`);
        }
      });
    }
  }

  // Peluru melewati petak kosong & petak sendiri, berhenti di kastel, mengenai petak lawan pertama.
  const foeAt = (s, pi, i) => s.players.some((q, qi) => qi !== pi && hidx(q) === i);
  function trace(s, pi, x, y, d) {
    const [dx, dy] = DIRS[d], path = [];
    for (x += dx, y += dy; inb(x, y); x += dx, y += dy) {
      const i = y * W + x, c = s.cells[i];
      if (c.castle >= 0) break;
      path.push(i);
      if (c.owner !== pi && (c.owner >= 0 || foeAt(s, pi, i))) return { path, hit: i };
    }
    return { path, hit: -1 };
  }

  function fire(s, x, y, d) {
    const pi = s.turn;
    if (s.phase !== 'action' || !inb(x, y)) return false;
    const c = s.cells[y * W + x];
    if (c.owner !== pi || !c.cannon || c.fired) return false;
    const tr = trace(s, pi, x, y, d);
    c.fired = true;
    s.fx.push({ t: 'shot', from: y * W + x, cells: tr.path });
    if (tr.hit >= 0) {
      const own = s.cells[tr.hit].owner;
      log(s, own < 0 ? `Meriam ${pname(s, pi)} kena sasaran!` : `Meriam ${pname(s, pi)} menghancurkan petak ${pname(s, own)}.`);
      s.fx.push({ t: 'boom', cells: [tr.hit] });
      hit(s, tr.hit);
    } else log(s, `Meriam ${pname(s, pi)} meleset.`);
    return true;
  }

  function bombCells(s, pi, x, y) {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!inb(x + dx, y + dy)) continue;
      const i = (y + dy) * W + x + dx, c = s.cells[i];
      if (c.castle < 0 && c.owner !== pi && (c.owner >= 0 || foeAt(s, pi, i))) out.push(i);
    }
    return out;
  }

  function canUse(s, key) {
    const p = s.players[s.turn];
    if (s.phase !== 'action' || !(p.inv[key] > 0)) return false;
    if ((key === 'tele' || key === 'dash') && p.stunned) return false;
    if (key === 'tele' && p.carrying >= 0) return false;
    return true;
  }

  function useItem(s, key, x, y) {
    if (!canUse(s, key)) return false;
    const pi = s.turn, p = s.players[pi];
    if (key === 'dash') {
      s.mp += 3;
      log(s, `${p.name} memakai Sprint (+3 langkah).`);
    } else if (key === 'block') {
      s.piece = randPiece(s);
      if (anyPlacement(s, s.piece)) s.phase = 'place';
      else { s.piece = null; log(s, 'Tidak ada tempat untuk balok ekstra.'); }
      log(s, `${p.name} memakai Balok ekstra.`);
    } else {
      if (!inb(x, y)) return false;
      const i = y * W + x, c = s.cells[i];
      if (key === 'cannon') {
        if (c.owner !== pi || c.castle >= 0 || c.cannon) return false;
        c.cannon = true; c.fired = false;
        log(s, `${p.name} memasang meriam.`);
      } else if (key === 'tele') {
        if (c.owner !== pi || i === hidx(p)) return false;
        p.hx = x; p.hy = y;
        log(s, `${p.name} berteleport.`);
        pickupAt(s, pi);
      } else if (key === 'bomb') {
        const cells = bombCells(s, pi, x, y);
        log(s, `${p.name} menjatuhkan Bom (${cells.length} petak kena).`);
        s.fx.push({ t: 'boom', cells: cells.length ? cells : [i] });
        for (const j of cells) hit(s, j);
      } else return false;
    }
    p.inv[key]--;
    return true;
  }

  // ---------- jurus kelas ----------
  function canJurus(s) {
    const p = s.players[s.turn];
    return s.phase === 'action' && p.energy >= TUNE.energy && !(p.cls === 'runner' && p.stunned);
  }
  function fortCells(s, pi) {
    const p = s.players[pi], out = new Set(), [cx, cy] = s.castles[pi];
    for (const [ox, oy, d] of [[p.hx, p.hy, TUNE.fort], [cx, cy, 1]])
      for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        const i = (oy + dy) * W + ox + dx;
        if (inb(ox + dx, oy + dy) && s.cells[i].owner === pi && s.cells[i].castle < 0 && s.cells[i].hp === 1) out.add(i);
      }
    return [...out];
  }
  function jurus(s) {
    if (!canJurus(s)) return false;
    const pi = s.turn, p = s.players[pi];
    p.energy = 0;
    p.stat.jurus++;
    log(s, `${p.name} memakai jurus ${JURUS[p.cls].name}!`);
    let cells = [];
    if (p.cls === 'builder') { cells = fortCells(s, pi); for (const i of cells) s.cells[i].hp = 2; }
    else if (p.cls === 'runner') { p.glide = true; s.mp += 3; cells = [hidx(p)]; }
    else if (p.cls === 'gunner') {
      p.inv.cannon++;
      s.cells.forEach((c, i) => { if (c.owner === pi && c.cannon) { c.fired = false; cells.push(i); } });
    } else {
      const pool = [];
      s.cells.forEach((c, i) => { if (c.owner >= 0 && c.owner !== pi && c.castle < 0) pool.push(i); });
      while (pool.length && cells.length < (p.many ? TUNE.many.meteor : 5)) cells.push(pool.splice((rnd(s) * pool.length) | 0, 1)[0]);
    }
    s.fx.push({ t: 'jurus', cells, pi, cls: p.cls });
    if (p.cls === 'mage' && cells.length) {
      s.fx.push({ t: 'boom', cells });
      for (const i of cells) hit(s, i);
    }
    return true;
  }

  // Poin: wilayah + penculikan + KO. Menentukan pemenang bila ronde habis.
  function score(s, pi) {
    const p = s.players[pi];
    return s.cells.filter((c) => c.owner === pi && c.castle < 0).length * TUNE.pTile + p.stat.grab * TUNE.pGrab + p.stat.ko * TUNE.pKo;
  }
  // Ronde habis: poin tertinggi menang; kalau seri, main satu ronde lagi.
  function timeUp(s) {
    if (s.round < s.lastRound) return false;
    const pts = s.players.map((p, i) => score(s, i)), best = Math.max(...pts);
    if (pts.filter((v) => v === best).length > 1) { log(s, 'Poin seri — tambah satu ronde!'); return false; }
    s.winner = pts.indexOf(best); s.winBy = 'poin'; s.phase = 'over';
    log(s, `Ronde habis — ${pname(s, s.winner)} menang dengan ${best} poin!`);
    return true;
  }

  function endTurn(s) {
    if (s.phase !== 'action') return false;
    if (++s.acted >= s.players.length) { if (!timeUp(s)) beginRound(s); }
    else beginAction(s, (s.turn + 1) % s.players.length);
    return true;
  }

  // ---------- AI ----------
  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(d, i) {
      const a = this.a;
      let n = a.length;
      a.push([d, i]);
      while (n > 0) {
        const m = (n - 1) >> 1;
        if (a[m][0] <= a[n][0]) break;
        [a[m], a[n]] = [a[n], a[m]]; n = m;
      }
    }
    pop() {
      const a = this.a, top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        for (let n = 0; ;) {
          const l = 2 * n + 1, r = l + 1;
          let m = n;
          if (l < a.length && a[l][0] < a[m][0]) m = l;
          if (r < a.length && a[r][0] < a[m][0]) m = r;
          if (m === n) break;
          [a[m], a[n]] = [a[n], a[m]]; n = m;
        }
      }
      return top;
    }
  }

  function enterCost(s, pi, i) {
    const c = s.cells[i];
    if (c.castle >= 0) return c.castle === pi ? 1 : INF;
    if (c.owner === pi) return 1;
    if (c.owner < 0) { const k = stepCost(s, pi, i); return k ? k + 1 : 20; }
    return c.hp > 1 ? 120 : 60;
  }

  // F[i] = ongkos dari petak i ke tujuan (jalan sendiri murah, kosong = perlu balok, lawan = perlu meriam).
  function field(s, pi) {
    const F = new Int32Array(N).fill(INF), heap = new Heap(), p = s.players[pi];
    const goal = (i) => { if (F[i] !== 0) { F[i] = 0; heap.push(0, i); } };
    if (p.carrying >= 0) goal(cidx(s, pi));
    else {
      let any = false;
      for (let k = 0; k < s.players.length; k++) {
        if (k === pi) continue;
        const pr = s.princess[k];
        if (pr.st === 'home') { nbs(cidx(s, k)).forEach(goal); any = true; }
        else if (pr.st === 'dropped' && stepCost(s, pi, pr.y * W + pr.x)) { goal(pr.y * W + pr.x); any = true; }
      }
      if (!any) for (let k = 0; k < s.players.length; k++) if (k !== pi) nbs(cidx(s, k)).forEach(goal);
    }
    while (heap.size) {
      const [d, u] = heap.pop();
      if (d > F[u]) continue;
      const cu = enterCost(s, pi, u);
      if (cu >= INF) continue;
      for (const v of nbs(u)) {
        if (d + cu < F[v]) { F[v] = d + cu; heap.push(d + cu, v); }
      }
    }
    return F;
  }

  function bestPlacement(s) {
    const pi = s.turn, p = s.players[pi], hi = hidx(p);
    const guard = nbs(cidx(s, pi));
    let best = null;
    for (const r of rotations(s.piece)) {
      for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
        if (!canPlace(s, r, ox, oy)) continue;
        const idxs = r.map(([x, y]) => (oy + y) * W + ox + x);
        for (const i of idxs) { s.cells[i].owner = pi; s.cells[i].hp = 1; }
        let score = -field(s, pi)[hi] + scanCombos(s, pi, false).length * 40 + rnd(s) * [90, 28, 3][p.lvl];
        let touch = false;
        for (const i of idxs) {
          if (s.cells[i].pickup) score += 50;
          if (guard.includes(i)) score += 25;
          if (!touch) touch = nbs(i).some((j) => !idxs.includes(j) && s.cells[j].owner === pi);
        }
        if (touch) score += 2;
        for (const i of idxs) { s.cells[i].owner = -1; s.cells[i].hp = 0; }
        if (!best || score > best.score) best = { score, cells: r, ox, oy };
      }
    }
    return best;
  }

  function hitValue(s, pi, i) {
    const c = s.cells[i];
    let v = c.hp > 1 ? 0.2 : 0.3;
    s.players.forEach((q, qi) => {
      if (qi === pi || hidx(q) !== i) return;
      v += q.carrying === pi ? 100 : q.carrying >= 0 ? 30 : 6;
    });
    if (c.cannon) v += 8;
    const mine = s.princess[pi];
    if (mine.st === 'dropped' && mine.y * W + mine.x === i && c.hp === 1) v += 80;
    if (c.owner >= 0 && adjacent(i, cidx(s, c.owner))) v += 1;
    return v;
  }

  // Nilai tembakan = nilai sasaran + seberapa banyak ia membuka jalan pahlawan.
  function shotScore(s, pi, x, y, d, Fb) {
    const tr = trace(s, pi, x, y, d);
    if (tr.hit < 0) return 0;
    const c = s.cells[tr.hit], hi = hidx(s.players[pi]);
    const keep = [c.owner, c.hp];
    c.hp--;
    if (c.hp <= 0) c.owner = -1;
    const Fa = field(s, pi)[hi];
    [c.owner, c.hp] = keep;
    return hitValue(s, pi, tr.hit) + Math.max(0, Fb - Fa) / 5;
  }

  function aiPlan(s, pi) {
    if (s.phase !== 'plan' || s.planned[pi]) return false;
    const keep = [s.turn, s.piece];
    s.turn = pi; s.piece = s.players[pi].piece;
    const b = bestPlacement(s);
    [s.turn, s.piece] = keep;
    return b ? planFor(s, pi, b.cells, b.ox, b.oy) : planFor(s, pi, null);
  }

  // Satu pintu untuk semua aksi pemain; dipakai klien (lokal & uji coba) dan server (otoritatif).
  function validPiece(piece, cells) {
    if (!piece || !Array.isArray(cells)) return false;
    const key = JSON.stringify(cells);
    return rotations(piece).some((r) => JSON.stringify(r) === key);
  }
  function act(s, seat, a) {
    if (!a || s.phase === 'over') return false;
    if (a.t === 'plan') {
      if (a.skip) return planFor(s, seat, null);
      return seat >= 0 && seat < s.players.length && validPiece(s.players[seat].piece, a.cells) && planFor(s, seat, a.cells, a.ox | 0, a.oy | 0);
    }
    if (seat !== s.turn || s.phase === 'plan') return false;
    switch (a.t) {
      case 'place': return a.skip ? skipPlace(s) : validPiece(s.piece, a.cells) && place(s, a.cells, a.ox | 0, a.oy | 0);
      case 'move': return moveHero(s, a.x | 0, a.y | 0);
      case 'bump': return bump(s, a.q | 0);
      case 'grab': return grab(s, a.k | 0);
      case 'rescue': return rescue(s);
      case 'fire': return fire(s, a.x | 0, a.y | 0, a.d & 3);
      case 'item': return Object.prototype.hasOwnProperty.call(ITEMS, a.key) && useItem(s, a.key, a.x == null ? -1 : a.x | 0, a.y == null ? -1 : a.y | 0);
      case 'jurus': return jurus(s);
      case 'end': return endTurn(s);
    }
    return false;
  }

  function wantJurus(s, pi, Fb) {
    const p = s.players[pi];
    if (p.cls === 'builder') return fortCells(s, pi).length >= 4 || p.carrying >= 0;
    if (p.cls === 'mage') return s.cells.filter((c) => c.owner >= 0 && c.owner !== pi && c.castle < 0).length >= 10;
    if (p.cls === 'gunner') return s.cells.some((c, i) => c.owner === pi && c.cannon && c.fired &&
      [0, 1, 2, 3].some((d) => shotScore(s, pi, i % W, (i / W) | 0, d, Fb) >= 2)) || !s.cells.some((c) => c.owner === pi && c.cannon);
    if (!s.mp) return false;
    p.glide = true;   // coba dulu: apakah Kilat membuka jalan?
    const { dist } = reach(s, s.mp + 3), F = field(s, pi);
    p.glide = false;
    let m = INF;
    for (let i = 0; i < N; i++) if (dist[i] >= 0) m = Math.min(m, F[i]);
    return m === 0;
  }

  function aiStep(s) {
    if (s.phase === 'over') return false;
    const pi = s.turn, p = s.players[pi];
    if (s.phase === 'plan') return aiPlan(s, s.turn);
    if (s.phase === 'place') {
      const b = bestPlacement(s);
      if (b) place(s, b.cells, b.ox, b.oy); else skipPlace(s);
      return true;
    }
    if (canUse(s, 'block') && !p.lazy) return useItem(s, 'block');

    const hi = hidx(p), F = field(s, pi), Fb = F[hi];
    let best = null;
    const consider = (v, act) => { if (!best || v > best.v) best = { v, act }; };
    if (!p.lazy && canJurus(s) && wantJurus(s, pi, Fb)) return jurus(s);

    s.cells.forEach((c, i) => {
      if (c.owner !== pi || !c.cannon || c.fired || p.lazy) return;
      for (let d = 0; d < 4; d++) {
        const v = shotScore(s, pi, i % W, (i / W) | 0, d, Fb);
        if (v > 0) consider(v, () => fire(s, i % W, (i / W) | 0, d));
      }
    });
    if (best) return best.act();

    if (canUse(s, 'cannon') && !p.lazy) {
      s.cells.forEach((c, i) => {
        if (c.owner !== pi || c.castle >= 0 || c.cannon) return;
        for (let d = 0; d < 4; d++) {
          const v = shotScore(s, pi, i % W, (i / W) | 0, d, Fb);
          if (v >= 2) consider(v, () => useItem(s, 'cannon', i % W, (i / W) | 0));
        }
      });
      if (best) return best.act();
    }

    if (canUse(s, 'bomb') && s.round >= 3 && !p.lazy) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0;
        for (const i of bombCells(s, pi, x, y)) v += hitValue(s, pi, i) + 0.7;
        if (v >= 6) consider(v, () => useItem(s, 'bomb', x, y));
      }
      if (best) return best.act();
    }

    const mine = s.princess[pi];
    if (mine.st === 'dropped' && rescue(s)) return true;
    const foes = s.players.map((q, qi) => qi).filter((qi) => qi !== pi && adjacent(hi, hidx(s.players[qi])));
    for (const qi of foes) if (s.players[qi].carrying >= 0 && bump(s, qi)) return true;
    if (p.carrying < 0) for (let k = 0; k < s.players.length; k++) if (grab(s, k)) return true;

    if (s.mp > 0) {
      const { dist } = reach(s);
      let to = hi;
      for (let i = 0; i < N; i++) {
        if (dist[i] <= 0) continue;
        if (F[i] < F[to] || (to !== hi && F[i] === F[to] && dist[i] < dist[to])) to = i;
      }
      if (to !== hi) return moveHero(s, to % W, (to / W) | 0);
      for (const qi of foes) if (s.players[qi].stun === 0 && bump(s, qi)) return true;
    }

    if (canUse(s, 'tele') && !p.lazy) {
      let to = hi;
      s.cells.forEach((c, i) => { if (c.owner === pi && F[i] < F[to]) to = i; });
      if (Fb - F[to] >= 50) return useItem(s, 'tele', to % W, (to / W) | 0);
    }
    if (canUse(s, 'dash') && s.mp === 0 && !p.lazy) {
      const { dist } = reach(s, 3);
      for (let i = 0; i < N; i++) if (dist[i] > 0 && F[i] < Fb) return useItem(s, 'dash');
    }
    return endTurn(s);
  }

  // Catat aksi yang benar-benar terjadi, dipakai tombol Saran untuk membaca pilihan AI.
  let tap = null;
  const tapped = (fn, make) => (...a) => { const ok = fn(...a); if (ok && tap) tap(make(...a)); return ok; };
  planFor = tapped(planFor, (s, pi, cells, ox, oy) => (cells ? { t: 'plan', cells, ox, oy } : { t: 'plan', skip: true }));
  place = tapped(place, (s, cells, ox, oy) => ({ t: 'place', cells, ox, oy }));
  moveHero = tapped(moveHero, (s, x, y) => ({ t: 'move', x, y }));
  bump = tapped(bump, (s, q) => ({ t: 'bump', q }));
  grab = tapped(grab, (s, k) => ({ t: 'grab', k }));
  rescue = tapped(rescue, () => ({ t: 'rescue' }));
  fire = tapped(fire, (s, x, y, d) => ({ t: 'fire', x, y, d }));
  useItem = tapped(useItem, (s, key, x, y) => ({ t: 'item', key, x, y }));
  jurus = tapped(jurus, () => ({ t: 'jurus' }));
  endTurn = tapped(endTurn, () => ({ t: 'end' }));
  // Langkah yang akan diambil AI terbaik; keadaan asli tidak berubah.
  function suggest(s, seat) {
    const c = JSON.parse(JSON.stringify(s));
    let got = null;
    if (c.phase !== 'plan') seat = c.turn;
    c.players[seat].lvl = 2; c.players[seat].lazy = false;
    tap = (a) => { got = got || a; };
    try { if (c.phase === 'plan') aiPlan(c, seat); else aiStep(c); } finally { tap = null; }
    return got;
  }

  root.Engine = {
    JURUS, TUNE, score, jurus, canJurus, fortCells, isFinal, stepCost, suggest,
    W, H, CASTLES, DIRS, CLASSES, ITEMS, ITEM_KEYS,
    newGame, rotate, canPlace, plan, planFor, aiPlan, act, place, skipPlace, reach, moveHero, bump, grab, rescue,
    trace, fire, bombCells, canUse, useItem, endTurn, aiStep, baseMp, carryMp, comboNeed, describe
  };
})(typeof window !== 'undefined' ? window : globalThis);
