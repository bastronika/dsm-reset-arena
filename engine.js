// DSM Reset Arena — aturan permainan + AI. Tanpa DOM, bisa dijalankan di Node untuk uji.
(function (root) {
  'use strict';

  const W = 15, H = 11, N = W * H;
  const CASTLES = [[1, 1], [13, 9], [13, 1], [1, 9]];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const INF = 1e9;

  const CLASSES = {
    builder: { name: 'Tukang', desc: 'Kombo cukup 4 petak sebaris (normal 5).' },
    runner: { name: 'Pelari', desc: '7 langkah per giliran (normal 5).' },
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
  const cidx = (k) => CASTLES[k][1] * W + CASTLES[k][0];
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
      W, H, seed: (cfg.seed == null ? (Math.random() * 2 ** 31) | 0 : cfg.seed),
      cells: [], players: [], princess: [],
      turn: 0, round: 0, phase: 'plan', mp: 0, piece: null, winner: -1,
      plans: [], planned: [], first: 0, acted: 0,
      log: [], fx: []
    };
    for (let i = 0; i < N; i++) s.cells.push({ owner: -1, hp: 0, castle: -1, cannon: false, fired: false, pickup: null });
    cfg.players.forEach((pc, i) => {
      const [cx, cy] = CASTLES[i];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = s.cells[(cy + dy) * W + cx + dx];
        c.owner = i; c.hp = 1;
      }
      s.cells[cidx(i)].castle = i;
      const inv = { cannon: 1, bomb: 0, tele: 0, dash: 0, block: 0 };
      if (pc.cls === 'gunner') inv.cannon = 2;
      if (pc.cls === 'mage') { inv.tele = 1; inv.bomb = 1; }
      s.players.push({
        name: pc.name, cls: pc.cls, ai: !!pc.ai, hx: cx, hy: cy,
        stun: 0, stunned: false, carrying: -1, inv, queue: [], piece: null
      });
      s.princess.push({ st: 'home', x: cx, y: cy });
    });
    for (const p of s.players) p.queue = [randPiece(s), randPiece(s)];
    beginRound(s);
    return s;
  }

  function baseMp(p) { return p.cls === 'runner' ? 7 : 5; }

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
    if (s.round > 1 && s.round % 2 === 0) spawnPickup(s);
    // pasokan makin sering di ronde akhir supaya permainan tidak buntu
    if (s.round > 1 && s.round % (s.round >= 25 ? 2 : 5) === 0) {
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
    s.mp = p.stunned ? 0 : (p.carrying >= 0 ? 3 : baseMp(p));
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

  function comboNeed(p) { return p.cls === 'builder' ? 4 : 5; }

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
    if (c.pickup) {
      s.players[pi].inv[c.pickup]++;
      log(s, `${pname(s, pi)} mengambil peti: ${ITEMS[c.pickup].name}.`);
      c.pickup = null;
    }
  }
  function applyCombos(s, pi) {
    for (const run of scanCombos(s, pi, true)) {
      giveItem(s, pi, `kombo ${run.length}`);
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
  function reach(s, limit) {
    const pi = s.turn, p = s.players[pi];
    const dist = new Int16Array(N).fill(-1), prev = new Int16Array(N).fill(-1);
    const max = limit == null ? s.mp : limit;
    const q = [hidx(p)];
    dist[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      if (dist[u] >= max) continue;
      for (const v of nbs(u)) {
        if (dist[v] >= 0 || s.cells[v].owner !== pi) continue;
        dist[v] = dist[u] + 1; prev[v] = u; q.push(v);
      }
    }
    return { dist, prev };
  }

  function win(s, pi, k) {
    s.princess[k].st = 'home';
    s.phase = 'over';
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
      p.hx = u % W; p.hy = (u / W) | 0;
      s.mp--;
      if (s.cells[u].castle === pi && p.carrying >= 0) { win(s, pi, p.carrying); p.carrying = -1; return true; }
      if (pickupAt(s, pi)) break;
    }
    return true;
  }

  function ko(s, qi) {
    const q = s.players[qi];
    if (q.carrying >= 0) {
      const pr = s.princess[q.carrying];
      pr.st = 'dropped'; pr.x = q.hx; pr.y = q.hy;
      log(s, `Putri ${pname(s, q.carrying)} terlepas dari ${q.name}!`);
      q.carrying = -1;
    }
    [q.hx, q.hy] = CASTLES[qi];
    q.stun = 1;
    log(s, `${q.name} KO — kembali ke kastel dan pingsan 1 giliran.`);
  }

  function bump(s, qi) {
    const pi = s.turn, p = s.players[pi], q = s.players[qi];
    if (!q || s.phase !== 'action' || qi === pi || s.mp < 2 || !adjacent(hidx(p), hidx(q))) return false;
    s.mp -= 2;
    log(s, `${p.name} menghajar ${q.name}!`);
    s.fx.push({ t: 'boom', cells: [hidx(q)] });
    ko(s, qi);
    return true;
  }

  function grab(s, k) {
    const pi = s.turn, p = s.players[pi];
    if (s.phase !== 'action' || !s.princess[k] || k === pi || p.carrying >= 0 || s.mp < 1) return false;
    if (s.princess[k].st !== 'home' || !adjacent(hidx(p), cidx(k))) return false;
    s.princess[k].st = 'carried';
    p.carrying = k;
    s.mp = Math.min(s.mp - 1, 2);
    log(s, `${p.name} menculik Putri ${pname(s, k)}!`);
    return true;
  }

  function rescue(s) {
    const pi = s.turn, p = s.players[pi], pr = s.princess[pi];
    if (s.phase !== 'action' || pr.st !== 'dropped' || s.mp < 1) return false;
    if (!adjacent(hidx(p), pr.y * W + pr.x)) return false;
    s.mp--;
    pr.st = 'home'; [pr.x, pr.y] = CASTLES[pi];
    log(s, `${p.name} menyelamatkan putrinya — ia kembali ke kastel.`);
    return true;
  }

  // ---------- meriam & item ----------
  function hit(s, i) {
    const c = s.cells[i];
    s.players.forEach((q, qi) => { if (hidx(q) === i && c.castle < 0) ko(s, qi); });
    c.cannon = false;
    c.hp--;
    if (c.hp <= 0) {
      c.owner = -1; c.hp = 0; c.fired = false;
      s.princess.forEach((pr, k) => {
        if (pr.st === 'dropped' && pr.y * W + pr.x === i) {
          pr.st = 'home'; [pr.x, pr.y] = CASTLES[k];
          log(s, `Putri ${pname(s, k)} lari pulang ke kastelnya.`);
        }
      });
    }
  }

  // Peluru melewati petak kosong & petak sendiri, berhenti di kastel, mengenai petak lawan pertama.
  function trace(s, pi, x, y, d) {
    const [dx, dy] = DIRS[d], path = [];
    for (x += dx, y += dy; inb(x, y); x += dx, y += dy) {
      const i = y * W + x, c = s.cells[i];
      if (c.castle >= 0) break;
      path.push(i);
      if (c.owner >= 0 && c.owner !== pi) return { path, hit: i };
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
      log(s, `Meriam ${pname(s, pi)} menghancurkan petak ${pname(s, s.cells[tr.hit].owner)}.`);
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
      if (c.castle < 0 && c.owner >= 0 && c.owner !== pi) out.push(i);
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

  function endTurn(s) {
    if (s.phase !== 'action') return false;
    if (++s.acted >= s.players.length) beginRound(s);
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
    if (c.owner < 0) return 20;
    return c.hp > 1 ? 120 : 60;
  }

  // F[i] = ongkos dari petak i ke tujuan (jalan sendiri murah, kosong = perlu balok, lawan = perlu meriam).
  function field(s, pi) {
    const F = new Int32Array(N).fill(INF), heap = new Heap(), p = s.players[pi];
    const goal = (i) => { if (F[i] !== 0) { F[i] = 0; heap.push(0, i); } };
    if (p.carrying >= 0) goal(cidx(pi));
    else {
      let any = false;
      for (let k = 0; k < s.players.length; k++) {
        if (k === pi) continue;
        const pr = s.princess[k];
        if (pr.st === 'home') { nbs(cidx(k)).forEach(goal); any = true; }
        else if (pr.st === 'dropped' && s.cells[pr.y * W + pr.x].owner === pi) { goal(pr.y * W + pr.x); any = true; }
      }
      if (!any) for (let k = 0; k < s.players.length; k++) if (k !== pi) nbs(cidx(k)).forEach(goal);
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
    const guard = nbs(cidx(pi));
    let best = null;
    for (const r of rotations(s.piece)) {
      for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
        if (!canPlace(s, r, ox, oy)) continue;
        const idxs = r.map(([x, y]) => (oy + y) * W + ox + x);
        for (const i of idxs) { s.cells[i].owner = pi; s.cells[i].hp = 1; }
        let score = -field(s, pi)[hi] + scanCombos(s, pi, false).length * 40 + rnd(s) * 3;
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
    if (adjacent(i, cidx(c.owner))) v += 1;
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
      case 'end': return endTurn(s);
    }
    return false;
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
    if (canUse(s, 'block')) return useItem(s, 'block');

    const hi = hidx(p), F = field(s, pi), Fb = F[hi];
    let best = null;
    const consider = (v, act) => { if (!best || v > best.v) best = { v, act }; };

    s.cells.forEach((c, i) => {
      if (c.owner !== pi || !c.cannon || c.fired) return;
      for (let d = 0; d < 4; d++) {
        const v = shotScore(s, pi, i % W, (i / W) | 0, d, Fb);
        if (v > 0) consider(v, () => fire(s, i % W, (i / W) | 0, d));
      }
    });
    if (best) return best.act();

    if (canUse(s, 'cannon')) {
      s.cells.forEach((c, i) => {
        if (c.owner !== pi || c.castle >= 0 || c.cannon) return;
        for (let d = 0; d < 4; d++) {
          const v = shotScore(s, pi, i % W, (i / W) | 0, d, Fb);
          if (v >= 2) consider(v, () => useItem(s, 'cannon', i % W, (i / W) | 0));
        }
      });
      if (best) return best.act();
    }

    if (canUse(s, 'bomb') && s.round >= 3) {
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

    if (canUse(s, 'tele')) {
      let to = hi;
      s.cells.forEach((c, i) => { if (c.owner === pi && F[i] < F[to]) to = i; });
      if (Fb - F[to] >= 50) return useItem(s, 'tele', to % W, (to / W) | 0);
    }
    if (canUse(s, 'dash') && s.mp === 0) {
      const { dist } = reach(s, 3);
      for (let i = 0; i < N; i++) if (dist[i] > 0 && F[i] < Fb) return useItem(s, 'dash');
    }
    return endTurn(s);
  }

  root.Engine = {
    W, H, CASTLES, DIRS, CLASSES, ITEMS, ITEM_KEYS,
    newGame, rotate, canPlace, plan, planFor, aiPlan, act, place, skipPlace, reach, moveHero, bump, grab, rescue,
    trace, fire, bombCells, canUse, useItem, endTurn, aiStep, baseMp, comboNeed
  };
})(typeof window !== 'undefined' ? window : globalThis);
