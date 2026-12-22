// DSM Reset Arena — HUD, input, dan sesi (lokal / online). Aturan ada di engine.js, arena 3D di scene3d.js.
(function () {
  'use strict';
  const E = window.Engine, B = window.Board3D, Sfx = window.Sfx, W = E.W, H = E.H;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LEVELS = ['Mudah', 'Normal', 'Sulit'];
  const NAMES = ['Kuning', 'Merah', 'Biru', 'Sian'];
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    cannon: svg('<rect x="10.5" y="1" width="3" height="22" rx="1"/><rect x="1" y="10.5" width="22" height="3" rx="1"/><circle cx="12" cy="12" r="6"/>'),
    bomb: svg('<circle cx="10.5" cy="14.5" r="7.5"/><path d="m14.5 8.5 3-3 1.6 1.6-3 3z"/><path d="m19.5 1 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/>'),
    tele: svg('<path d="M12 3a9 9 0 1 0 9 9h-2.6A6.4 6.4 0 1 1 12 5.6z"/><circle cx="12" cy="12" r="3"/><path d="m12 0 4.5 4.3L12 8.6z"/>'),
    dash: svg('<path d="M13.5 1 4 13.5h6.2L8.5 23 20 9.5h-6.8z"/>'),
    block: svg('<path d="M2 2h9v9H2zM13 2h9v9h-9zM13 13h9v9h-9z"/>'),
    crown: svg('<path d="M3 18 2 7l5 4 5-8 5 8 5-4-1 11zM4 20h16v2H4z"/>'),
    builder: svg('<path d="M3 5h11l3 3-2.5 2.5L13 9H9v12H6V9H3z"/>'),
    runner: svg('<path d="M13.5 1 4 13.5h6.2L8.5 23 20 9.5h-6.8z"/>'),
    gunner: svg('<circle cx="12" cy="12" r="4"/><path d="M11 1h2v6h-2zM11 17h2v6h-2zM1 11h6v2H1zM17 11h6v2h-6z"/>'),
    mage: svg('<path d="m12 1 2.6 6.9L22 9l-5.6 4.6L18.2 21 12 16.9 5.8 21l1.8-7.4L2 9l7.4-1.1z"/>'),
    jurus: svg('<path d="m12 1 2.2 6.3L20.500 5l-2.300 5.800L24 13l-5.800 2.200 2.300 5.800-6.300-2.300L12 24l-2.200-5.300L3.500 21l2.300-5.800L0 13l5.800-2.200L3.500 5l6.300 2.300z"/>'),
    sound: svg('<path d="M3 9v6h4l5 4V5L7 9z"/><path d="M15 8.5a4.5 4.5 0 0 1 0 7z"/>'),
    mute: svg('<path d="M3 9v6h4l5 4V5L7 9z"/><path d="m15.5 9.5 1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/>')
  };

  function store(key, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem('dsmResetArena:' + key));
      localStorage.setItem('dsmResetArena:' + key, JSON.stringify(v));
    } catch (e) { /* storage diblokir */ }
    return null;
  }
  let S = null, lastCfg = null, gen = 0, aiTimer = 0, aiSteps = 0, aiTurnKey = '', annKey = '';
  let mode = 'idle';      // idle | cannon | bomb | tele (memilih sasaran item)
  let sel = -1;           // meriam terpilih
  let rot = null, pieceKey = '', hover = -1, touch = false;
  let undo = [], tip = null, rush = false, undoKey = '', cpuFast = false;   // urungkan, saran, percepat CPU
  // sesi online: server memegang keadaan, klien hanya mengirim aksi
  const coarse = window.matchMedia('(hover: none)').matches;
  const touchUi = () => coarse || touch;
  const net = { on: false, code: '', token: '', seat: -1, es: null, room: null, gameId: -1, deadline: 0, lanUrl: '' };

  B.init($('board'), {
    touch: (t) => { touch = t; },
    hover: (i) => { if (i !== hover) { hover = i; if (myTurn()) renderBoard(); } },
    click: (i) => { if (S && !net.on && S.phase !== 'over' && !myTurn()) { rush = true; aiSoon(60); } else click(i); },
    // geser satu jari saat menaruh balok = memindahkan bayangan balok
    drag: (at) => {
      if (!myTurn() || !placing()) return false;
      const i = at();
      if (i >= 0 && i !== hover) { hover = i; tip = null; render(); }
      return true;
    },
    context: () => rotatePiece()
  });

  // ponsel mendatar: HUD di kiri/kanan, arena di tengah (lihat style.css)
  const landscape = window.matchMedia('(max-height: 520px) and (orientation: landscape)');
  const portrait = window.matchMedia('(max-width: 640px) and (orientation: portrait)');
  const setFrame = () => B.frame(landscape.matches ? { side: 172, top: 8, bottom: 30 } : portrait.matches ? { side: 0, top: 122, bottom: 214 } : null);
  portrait.addEventListener('change', setFrame);
  landscape.addEventListener('change', setFrame);
  setFrame();

  const placing = () => S.phase === 'plan' || S.phase === 'place';
  // pemain yang dikendalikan dari layar ini
  const actor = () => (net.on ? net.seat : S.turn);
  function myTurn() {
    if (!S || S.phase === 'over') return false;
    if (net.on) return S.phase === 'plan' ? !S.planned[net.seat] : S.turn === net.seat;
    return !S.players[S.turn].ai;
  }
  const curPiece = () => (S.phase === 'plan' ? S.players[actor()].piece : S.piece);

  function origin(i) {
    let mx = 0, my = 0;
    for (const [x, y] of rot) { mx = Math.max(mx, x); my = Math.max(my, y); }
    return [i % W - (mx >> 1), ((i / W) | 0) - (my >> 1)];
  }
  function rotatePiece() {
    if (!myTurn() || !placing() || !rot) return;
    rot = E.rotate(rot);
    Sfx.play('click');
    render();
  }

  // Lokal: langsung terapkan. Online: uji di salinan dulu, lalu kirim ke server.
  function tryAct(a) {
    if (net.on) {
      if (!E.act(JSON.parse(JSON.stringify(S)), net.seat, a)) return false;
      post('cmd', { cmd: 'act', a });
      mode = 'idle'; sel = -1;
      render();
      return true;
    }
    const before = JSON.stringify(S), turn = S.turn, round = S.round;
    if (!E.act(S, S.turn, a)) return false;
    // yang boleh diurungkan: berjalan, memasang meriam, teleport, sprint
    const safe = a.t === 'move' || (a.t === 'item' && ['cannon', 'tele', 'dash'].includes(a.key));
    if (safe && S.phase === 'action' && S.turn === turn && S.round === round) undo.push(before); else undo = [];
    tip = null;
    after(S.fx);
    return true;
  }

  function undoLast() {
    if (net.on || !undo.length || !myTurn()) return;
    S = JSON.parse(undo.pop());
    S.fx = [];
    mode = 'idle'; sel = -1; tip = null;
    Sfx.play('undo');
    render();
  }

  const ARAH = ['kanan', 'kiri', 'bawah', 'atas'];
  function suggest() {
    if (net.on || !myTurn()) return;
    const a = E.suggest(S, actor());
    if (!a) return;
    mode = 'idle'; sel = -1; tip = { cells: [], text: '' };
    const at = (x, y) => y * W + x;
    if (a.t === 'plan' || a.t === 'place') {
      if (a.skip) tip.text = 'Saran: lewati balok ini.';
      else {
        rot = a.cells;
        let mx = 0, my = 0;
        for (const [x, y] of rot) { mx = Math.max(mx, x); my = Math.max(my, y); }
        hover = at(a.ox + (mx >> 1), a.oy + (my >> 1));
        tip.cells = rot.map(([x, y]) => at(a.ox + x, a.oy + y));
        tip.text = touchUi() ? 'Saran: taruh di sini, lalu tekan LETAKKAN.' : 'Saran: klik di kotak kuning untuk menaruh balok.';
      }
    } else if (a.t === 'move') { tip.cells = [at(a.x, a.y)]; tip.text = 'Saran: jalan ke petak bertanda kuning.'; }
    else if (a.t === 'fire') { tip.cells = [at(a.x, a.y)]; tip.text = 'Saran: ketuk meriam ini, lalu tembak ke ' + ARAH[a.d] + '.'; }
    else if (a.t === 'item') { tip.cells = a.x == null ? [] : [at(a.x, a.y)]; tip.text = `Saran: pakai ${E.ITEMS[a.key].name}${a.x == null ? '' : ' di petak bertanda kuning'}.`; }
    else if (a.t === 'grab') { const [x, y] = S.castles[a.k]; tip.cells = [at(x, y)]; tip.text = 'Saran: culik putrinya sekarang!'; }
    else if (a.t === 'bump') { const q = S.players[a.q]; tip.cells = [at(q.hx, q.hy)]; tip.text = `Saran: hajar ${q.name}!`; }
    else if (a.t === 'rescue') { const p = S.princess[actor()]; tip.cells = [at(p.x, p.y)]; tip.text = 'Saran: selamatkan putrimu!'; }
    else if (a.t === 'jurus') tip.text = `Saran: pakai jurus ${E.JURUS[S.players[actor()].cls].name}!`;
    else tip.text = 'Saran: tidak ada langkah bagus lagi. Akhiri giliran.';
    Sfx.play('click');
    render();
  }

  // Meriam lawan yang sejajar dengan pahlawan tanpa penghalang.
  function inDanger() {
    const pi = actor(), me = S.players[pi], cell = me.hy * W + me.hx;
    if (S.cells[cell].castle >= 0) return false;
    return S.cells.some((c, i) => c.cannon && c.owner !== pi && [0, 1, 2, 3].some((d) => E.trace(S, c.owner, i % W, (i / W) | 0, d).hit === cell));
  }

  // ---------- input ----------
  function click(i) {
    if (!myTurn()) return;
    const x = i % W, y = (i / W) | 0, pi = actor(), c = S.cells[i];

    if (placing()) {
      if (touch && hover !== i) { hover = i; render(); return; }
      hover = i;
      placeNow();
      return;
    }
    if (mode !== 'idle') {
      const used = mode;
      // sentuh: ketukan pertama menampilkan area ledakan, ketukan kedua meledakkan
      if (used === 'bomb' && touch && hover !== i) { hover = i; renderBoard(); return; }
      if (tryAct({ t: 'item', key: mode, x, y })) { Sfx.play(used === 'tele' ? 'grab' : 'click'); mode = 'idle'; if (touch) hover = -1; }
      return;
    }
    if (sel >= 0) {
      const sx = sel % W, sy = (sel / W) | 0, was = sel;
      sel = -1;
      if (i !== was && (x === sx || y === sy)) {
        tryAct({ t: 'fire', x: sx, y: sy, d: x > sx ? 0 : x < sx ? 1 : y > sy ? 2 : 3 });
        return;
      }
    } else if (c.owner === pi && c.cannon && !c.fired) {
      sel = i;
      Sfx.play('click');
      return render();
    }
    if (c.castle >= 0 && c.castle !== pi && tryAct({ t: 'grab', k: c.castle })) return Sfx.play('grab');
    for (let q = 0; q < S.players.length; q++) {
      const o = S.players[q];
      if (q !== pi && o.hy * W + o.hx === i && tryAct({ t: 'bump', q })) return Sfx.play('ko');
    }
    const pr = S.princess[pi];
    if (pr.st === 'dropped' && pr.y * W + pr.x === i && tryAct({ t: 'rescue' })) return Sfx.play('pick');
    if (tryAct({ t: 'move', x, y })) return Sfx.play('move');
    render();
  }

  // Jatuhkan balok di posisi bayangan (tombol Letakkan, atau ketukan kedua di petak yang sama).
  function placeNow() {
    if (!myTurn() || !placing() || !rot || hover < 0) return;
    const [ox, oy] = origin(hover);
    if (tryAct({ t: S.phase === 'plan' ? 'plan' : 'place', cells: rot, ox, oy }) && touch) hover = -1;
    else render();
  }

  function itemClick(key) {
    if (key === 'jurus') { if (myTurn() && E.canJurus(S)) tryAct({ t: 'jurus' }); return; }
    if (!myTurn() || S.phase !== 'action' || !E.canUse(S, key)) return;
    sel = -1; tip = null;
    Sfx.play('click');
    if (key === 'dash' || key === 'block') { mode = 'idle'; tryAct({ t: 'item', key }); return; }
    mode = mode === key ? 'idle' : key;
    render();
  }

  function endTurn() { if (myTurn() && S.phase === 'action') tryAct({ t: 'end' }); }
  function skipPiece() { if (myTurn() && placing()) tryAct({ t: S.phase === 'plan' ? 'plan' : 'place', skip: true }); }

  function setSoundLabel() {
    const label = 'Suara: ' + (Sfx.muted ? 'mati' : 'nyala');
    $('btnSound').innerHTML = (Sfx.muted ? ICON.mute : ICON.sound) + `<span class="lg"> ${label}</span>`;
    $('btnSound').setAttribute('aria-label', label);
  }
  function cancel() { tip = null; mode = 'idle'; sel = -1; if (touch) hover = -1; render(); }
  function toggleSound() { Sfx.toggle(); setSoundLabel(); Sfx.play('click'); }

  $('btnRot').onclick = rotatePiece;
  $('btnSkip').onclick = skipPiece;
  $('btnEnd').onclick = endTurn;
  $('btnCancel').onclick = cancel;
  $('btnUndo').onclick = undoLast;
  $('btnTip').onclick = suggest;
  $('btnPlace').onclick = placeNow;

  // sudut pandang: 3D miring atau tegak lurus dari atas (bawaan di layar sentuh)
  let topView = coarse;
  try { const v = localStorage.getItem('dsmResetArenaView'); if (v) topView = v === 'top'; } catch (e) { /* storage diblokir */ }
  function setView(on, save, snap) {
    topView = on;
    B.setTop(on, snap);
    $('btnView').textContent = on ? 'Tampak 3D' : 'Tampak atas';
    if (save) try { localStorage.setItem('dsmResetArenaView', on ? 'top' : '3d'); } catch (e) { /* storage diblokir */ }
  }
  $('btnView').onclick = () => { setView(!topView, true); Sfx.play('click'); };
  setView(topView, false, true);
  $('btnSound').onclick = toggleSound;
  $('items').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) itemClick(b.dataset.k); });
  document.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) b.blur(); });
  document.addEventListener('keydown', (ev) => {
    if (document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return;
    const k = ev.key.toLowerCase();
    if (k === 'r') rotatePiece();
    else if (k === 'z') undoLast();
    else if (k === 'h') suggest();
    else if (k === '6' || k === 'f') itemClick('jurus');
    else if (k === ' ' || k === 'enter') { ev.preventDefault(); endTurn(); }
    else if (k === 'escape') cancel();
    else if (k >= '1' && k <= '5') itemClick(E.ITEM_KEYS[+k - 1]);
    else if (k === 'q') B.orbit(-1);
    else if (k === 'e') B.orbit(1);
    else if (k === 'm') toggleSound();
    else if (k === 'v') setView(!topView, true);
  });

  // ---------- alur ----------
  function resetView() {
    mode = 'idle'; sel = -1; hover = -1; pieceKey = ''; annKey = ''; undo = []; tip = null; rush = false;
    B.reset(S);
  }

  function start(cfg) {
    lastCfg = cfg;
    gen++;
    clearTimeout(aiTimer);
    S = E.newGame(cfg);
    resetView();
    after(S.fx);
  }

  function announce(title, sub, cls) {
    const el = $('announce');
    $('annTitle').textContent = title;
    $('annSub').textContent = sub;
    el.className = 'announce ' + cls;
    void el.offsetWidth;
    el.classList.add('show');
  }

  // Teriakan besar di layar untuk momen penting
  function callout(effects) {
    const by = (t) => effects.find((f) => f.t === t), nm = (i) => S.players[i].name;
    const fin = by('final'), jr = by('jurus'), gr = by('grab'), ko = by('ko');
    if (fin) return announce('Babak penentuan', 'Petak kosong bisa diseberangi!', 'big');
    if (jr) return announce(E.JURUS[jr.cls].name + '!', `Jurus ${nm(jr.pi)}`, 'p' + jr.pi);
    if (gr) return announce('Diculik!', `Putri ${nm(gr.k)} dibawa lari`, 'p' + gr.k);
    if (ko) return announce('KO!', `${nm(ko.q)} kembali ke kastel`, 'p' + ko.q);
  }

  function aiSoon(ms) {
    if (net.on || !S || S.phase === 'over' || !S.players[S.turn].ai) return;
    const g = gen, tk = S.round + ':' + S.turn + ':' + (S.phase === 'plan');
    if (tk !== aiTurnKey) { aiTurnKey = tk; aiSteps = 0; rush = false; }
    clearTimeout(aiTimer);
    aiTimer = setTimeout(() => {
      if (g !== gen || net.on) return;
      if (++aiSteps > 60) E.endTurn(S); else E.aiStep(S);
      after(S.fx);
    }, ms);
  }

  function after(effects) {
    if (!net.on) S.fx = [];
    if (S.phase !== 'action' || !myTurn()) { mode = 'idle'; sel = -1; }
    render();
    B.fx(effects);
    const heard = new Set();
    for (const f of effects) {
      const name = f.t === 'spawn' ? 'pick' : f.t;   // suara bernama sama dengan efeknya
      if (!heard.has(name)) { heard.add(name); Sfx.play(name); }
    }

    if (S.phase === 'over') { if (annKey !== 'over') { annKey = 'over'; showOver(); } return; }
    const p = S.players[S.turn];
    if (S.phase !== 'action' || S.round + ':' + S.turn !== undoKey) { undo = []; undoKey = S.round + ':' + S.turn; }
    const key = S.phase === 'plan' ? 'r' + S.round : S.phase === 'action' ? 'a' + S.round + ':' + S.turn : annKey;
    if (key !== annKey) {
      annKey = key;
      if (S.phase === 'plan') announce(S.round >= S.lastRound ? 'Ronde terakhir' : 'Ronde ' + S.round, S.round >= S.lastRound ? 'Poin tertinggi menang' : 'Pilih tempat balok', S.round >= S.lastRound ? 'big' : 'mini');
      else {
        const mine = net.on ? S.turn === net.seat : !p.ai;
        if (mine) { announce('Giliran ' + p.name, '', 'mini p' + S.turn); Sfx.play('turn'); }
      }
    }
    callout(effects);
    if (touch && navigator.vibrate && effects.some((f) => f.t === 'ko' || f.t === 'boom')) navigator.vibrate(60);
    const fast = rush && aiTurnKey === S.round + ':' + S.turn + ':' + (S.phase === 'plan');
    aiSoon(fast ? 110 : S.phase === 'plan' ? 250 : cpuFast ? 280 : 560);
  }

  function showOver() {
    const dlg = $('dlgOver'), g = gen, id = net.gameId;
    B.celebrate(S.winner);
    Sfx.play('win');
    announce(S.players[S.winner].name, 'Menang!', 'p' + S.winner);
    dlg.className = 'dlg over p' + S.winner;
    $('overTitle').textContent = `${S.players[S.winner].name} menang!`;
    $('overText').textContent = S.winBy === 'poin' ? `Ronde habis. ${S.players[S.winner].name} unggul dengan ${E.score(S, S.winner)} poin.` : `Putri berhasil dibawa pulang pada ronde ${S.round}.`;
    $('overStats').innerHTML = overStats();
    const host = net.on && net.room && net.room.host === net.seat;
    $('btnAgain').hidden = net.on && !host;
    $('overNote').textContent = net.on && !host ? 'Menunggu host memulai pertandingan ulang…' : '';
    setTimeout(() => { if (g === gen && id === net.gameId && S.phase === 'over' && !dlg.open) dlg.showModal(); }, 2200);
  }

  // Gelar lucu untuk yang tertinggi di tiap catatan
  const GELAR = [['grab', 'Spesialis Culik'], ['ko', 'Tukang KO'], ['combo', 'Raja Kombo'], ['jurus', 'Master Jurus'], ['tiles', 'Juragan Tanah'], ['steps', 'Kaki Kilat']];
  function overStats() {
    const given = new Map();
    for (const [k, title] of GELAR) {
      const best = Math.max(...S.players.map((p) => p.stat[k]));
      const who = S.players.findIndex((p, i) => p.stat[k] === best && !given.has(i));
      if (best > 0 && who >= 0) given.set(who, title);
    }
    const row = (p, i) => `<tr class="p${i}"><th>${esc(p.name)}<small>${given.get(i) || 'Pantang Menyerah'}</small></th><td>${E.score(S, i)}</td><td>${p.stat.tiles}</td><td>${p.stat.combo}</td><td>${p.stat.ko}</td><td>${p.stat.grab}</td></tr>`;
    let win = '';
    const humans = S.players.filter((p) => !p.ai);
    if (!net.on && humans.length === 1) {
      const lvl = S.players.find((p) => p.ai).lvl, rec = store('record') || [0, 0, 0];
      if (!S.players[S.winner].ai) { rec[lvl]++; store('record', rec); }
      win = `<p class="muted small">Kemenanganmu — Mudah: ${rec[0]} · Normal: ${rec[1]} · Sulit: ${rec[2]}</p>`;
    }
    return `<table><thead><tr><td></td><td>Poin</td><td>Petak</td><td>Kombo</td><td>KO</td><td>Culik</td></tr></thead><tbody>${S.players.map(row).join('')}</tbody></table>${win}`;
  }

  // ---------- render ----------
  function render() {
    const pk = S.round + ':' + S.phase + ':' + actor() + ':' + JSON.stringify(placing() ? curPiece() : null);
    if (pk !== pieceKey) { pieceKey = pk; rot = placing() ? curPiece() : null; }
    renderBoard();
    renderHud();
  }

  function renderBoard() {
    const pi = actor(), p = S.players[pi], human = myTurn();
    const ghost = new Map(), rays = new Map(), targets = new Set();
    let dist = null, path = [];

    if (human && placing() && hover >= 0 && rot) {
      const [ox, oy] = origin(hover), ok = E.canPlace(S, rot, ox, oy);
      for (const [x, y] of rot) {
        const gx = ox + x, gy = oy + y;
        if (gx >= 0 && gy >= 0 && gx < W && gy < H) ghost.set(gy * W + gx, ok);
      }
    }
    // online: pilihan balok sendiri tetap terlihat sambil menunggu pemain lain
    const mine = net.on && S.phase === 'plan' && S.planned[pi] && S.plans[pi];
    if (mine) for (const [x, y] of mine.cells) ghost.set((mine.oy + y) * W + mine.ox + x, true);

    if (human && S.phase === 'action') {
      if (mode === 'idle' && sel < 0) {
        const r = E.reach(S);
        dist = r.dist;
        if (hover >= 0 && dist[hover] > 0) for (let u = hover; u !== p.hy * W + p.hx; u = r.prev[u]) path.unshift(u);
      }
      if (sel >= 0) for (let d = 0; d < 4; d++) {
        const tr = E.trace(S, pi, sel % W, (sel / W) | 0, d);
        for (const i of tr.path) rays.set(i, i === tr.hit);
      }
      if (mode === 'cannon') S.cells.forEach((c, i) => { if (c.owner === pi && c.castle < 0 && !c.cannon) targets.add(i); });
      if (mode === 'tele') S.cells.forEach((c, i) => { if (c.owner === pi && i !== p.hy * W + p.hx) targets.add(i); });
      if (mode === 'bomb' && hover >= 0) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = hover % W + dx, y = ((hover / W) | 0) + dy;
          if (x >= 0 && y >= 0 && x < W && y < H) targets.add(y * W + x);
        }
        for (const i of E.bombCells(S, pi, hover % W, (hover / W) | 0)) rays.set(i, true);
      }
    }
    const danger = human && S.phase === 'action' && inDanger() ? p.hy * W + p.hx : -1;
    B.sync(S, { pi, human, hover, sel, ghost, rays, targets, dist, path, danger, tips: tip ? tip.cells : [] });
  }

  function jurusHtml(p, on) {
    const J = E.JURUS[p.cls], need = E.TUNE.energy, full = p.energy >= need;
    return `<button class="slot jurus${full ? ' full' : ''}" data-k="jurus" style="--isi:${p.energy / need}" title="Jurus ${J.name}: ${E.describe(p.cls, p.many).jurus}" ${on && E.canJurus(S) ? '' : 'disabled'}>` +
      `<kbd>6</kbd><b>${full ? '' : p.energy + '/' + need}</b>${ICON.jurus}<span class="nm">${J.name}</span></button>`;
  }

  function pieceHtml(cells) {
    let mx = 0, my = 0;
    for (const [x, y] of cells) { mx = Math.max(mx, x); my = Math.max(my, y); }
    let html = '';
    for (let y = 0; y <= my; y++) for (let x = 0; x <= mx; x++)
      html += cells.some(([a, b]) => a === x && b === y) ? '<i></i>' : '<i class="off"></i>';
    return { html, cols: mx + 1 };
  }

  // Tujuan saat ini, dalam satu kalimat
  function goal(pi) {
    const me = S.players[pi], pr = S.princess[pi];
    if (me.carrying >= 0) return 'Bawa putri pulang ke kastelmu!';
    if (pr.st === 'carried') return `Putrimu diculik — tembak atau hajar ${S.players.find((q) => q.carrying === pi).name}!`;
    if (pr.st === 'dropped') return 'Putrimu terlepas — sentuh dia supaya pulang!';
    return 'Dekati kastel lawan, lalu culik putrinya';
  }

  function renderHud() {
    const over = S.phase === 'over', human = myTurn();
    const allPlan = net.on && S.phase === 'plan';
    const pi = over ? S.winner : allPlan ? net.seat : S.turn, p = S.players[pi];   // pemain yang disorot
    const me = S.players[actor()];
    $('stage').className = 'stage p' + pi;
    $('turnName').textContent = over ? `${p.name} menang` : allPlan ? 'Semua memilih balok' : `Giliran ${p.name}`;
    $('roundNo').textContent = `Ronde ${S.round}/${Math.max(S.lastRound, S.round)}`;
    $('stage').classList.toggle('final', E.isFinal(S));
    const waitFor = net.on && !human && !over;
    $('phase').textContent = over ? 'Permainan selesai'
      : allPlan ? (human ? 'Fase 1 · pilih tempat balokmu' : `Menunggu pemain lain… (${S.planned.filter(Boolean).length}/${S.players.length} siap)`)
        : waitFor ? (p.ai ? 'CPU sedang bermain…' : `Menunggu ${p.name}…`)
          : p.ai ? 'CPU sedang bermain… ketuk arena untuk mempercepat'
            : S.phase === 'plan' ? 'Fase 1 · pilih tempat balok'
              : S.phase === 'place' ? 'Balok ekstra · letakkan sekarang'
                : p.stunned ? 'Pingsan: tidak bisa bergerak, tapi masih bisa menembak' : goal(pi);

    const showPiece = human && placing() && rot;
    const tu = touchUi();
    let fits = false;
    if (showPiece && hover >= 0) { const [ox, oy] = origin(hover); fits = E.canPlace(S, rot, ox, oy); }
    $('pieceBox').hidden = !showPiece;
    $('btnPlace').hidden = !tu;
    $('btnPlace').disabled = !fits;
    $('actionBox').hidden = !(human && S.phase === 'action');
    if (showPiece) {
      const ph = pieceHtml(rot);
      $('piece').style.gridTemplateColumns = `repeat(${ph.cols}, 20px)`;
      $('piece').innerHTML = ph.html;
    }
    const pips = Math.max(S.mp, me.carrying >= 0 ? E.carryMp(me) : E.baseMp(me));
    $('mp').innerHTML = Array.from({ length: pips }, (_, n) => `<i class="${n < S.mp ? 'on' : ''}"></i>`).join('');
    $('items').innerHTML = E.ITEM_KEYS.map((k, n) =>
      `<button class="slot${mode === k ? ' active' : ''}" data-k="${k}" title="${E.ITEMS[k].name}" ${human && S.phase === 'action' && E.canUse(S, k) ? '' : 'disabled'}>` +
      `<kbd>${n + 1}</kbd><b>${me.inv[k]}</b>${ICON[k]}<span class="nm">${E.ITEMS[k].name}</span></button>`).join('') + jurusHtml(me, human && S.phase === 'action');
    const spent = human && S.phase === 'action' && S.mp === 0 && !S.cells.some((c) => c.owner === pi && c.cannon && !c.fired);
    $('btnEnd').classList.toggle('ready', spent);
    $('btnUndo').hidden = net.on || !(human && S.phase === 'action');
    $('btnUndo').disabled = !undo.length;
    $('btnTip').hidden = net.on || !human;

    const escHint = tu ? '' : ' · Esc batal';
    const tapHint = hover < 0 ? 'Ketuk petak kosong untuk menaruh balok.'
      : fits ? 'Tekan LETAKKAN, atau geser baloknya dulu.'
        : 'Tidak muat di sini. Geser atau putar baloknya.';
    $('btnCancel').hidden = !(human && S.phase === 'action' && (mode !== 'idle' || sel >= 0));
    $('hint').classList.toggle('tip', !!tip && human);
    $('hint').textContent = over || !human ? ''
      : tip ? tip.text
      : S.phase === 'plan' ? (tu ? tapHint : 'Klik petak kosong untuk menaruh balok. Klik kanan untuk memutar.')
        : S.phase === 'place' ? (tu ? 'Balok ekstra — ' + tapHint : 'Letakkan balok ekstra di petak kosong mana saja.')
          : mode === 'cannon' ? 'Pilih petakmu untuk memasang meriam' + escHint
            : mode === 'bomb' ? (tu ? 'Ketuk pusat ledakan 3×3, ketuk lagi untuk meledakkan' : 'Pilih pusat ledakan 3×3 · Esc batal')
              : mode === 'tele' ? 'Pilih petakmu sebagai tujuan teleport' + escHint
                : sel >= 0 ? (tu ? 'Ketuk' : 'Klik') + ' petak sebaris atau sekolom dengan meriam untuk menembak ke arah itu'
                  : inDanger() ? 'Awas, pahlawanmu di jalur meriam lawan!'
                    : spent ? 'Semua sudah dipakai. Akhiri giliranmu.'
                      : (tu ? 'Ketuk' : 'Klik') + ' petak bercahaya untuk jalan, meriam untuk menembak.';

    $('players').innerHTML = S.players.map((q, qi) => {
      const pr = S.princess[qi];
      const who = S.players.findIndex((o) => o.carrying === qi);
      const prHtml = pr.st === 'home' ? `<span class="ok">${ICON.crown} di kastel</span>`
        : pr.st === 'dropped' ? `<span class="warn">${ICON.crown} terlepas!</span>`
          : `<span class="bad">${ICON.crown} diculik ${esc(S.players[who].name)}!</span>`;
      const items = E.ITEM_KEYS.filter((k) => q.inv[k] > 0).map((k) => `<span>${ICON[k]}${q.inv[k]}</span>`).join('');
      const flags = [E.CLASSES[q.cls].name, net.on && qi === net.seat ? 'kamu' : q.ai ? 'CPU ' + (net.on ? '' : LEVELS[q.lvl]) : 'Manusia'];
      if (q.stun) flags.push('pingsan');
      const pts = `<span class="pts" title="Poin">${E.score(S, qi)}</span>`;
      const en = `<span class="en" title="Energi jurus"><i style="width:${q.energy / E.TUNE.energy * 100}%"></i></span>`;
      const seat = net.on && net.room ? net.room.seats[qi] : null;
      const dot = seat && seat.kind === 'human' ? `<i class="dot${seat.online ? '' : ' off'}" title="${seat.online ? 'terhubung' : 'terputus'}"></i>` : '';
      const ready = S.phase === 'plan' && S.planned[qi] ? '<span class="ready">✓ siap</span>' : '';
      const nx = pieceHtml(q.queue[0]);
      const now = !over && (S.phase === 'plan' ? (net.on ? !S.planned[qi] : qi === S.turn) : qi === S.turn);
      return `<div class="pcard p${qi}${now ? ' now' : ''}">` +
        `<div class="crest">${ICON[q.cls]}</div>` +
        `<div><div class="pname">${esc(q.name)}${dot}${pts}</div>${en}<div class="ptag">${flags.join(' · ')}</div>` +
        `<div class="pstat">${prHtml}${q.carrying >= 0 ? `<span class="warn">menggendong Putri ${esc(S.players[q.carrying].name)}</span>` : ''}${ready}<span class="inv">${items}</span></div></div>` +
        `<div class="pnext" title="Balok berikutnya" style="grid-template-columns:repeat(${nx.cols},6px)">${nx.html}</div></div>`;
    }).join('');

    $('log').innerHTML = S.log.slice(-6).reverse().map((m) => `<li>${esc(m)}</li>`).join('');
  }

  setInterval(() => {
    const el = $('timer'), left = net.on && S && S.phase !== 'over' && net.deadline ? Math.max(0, Math.ceil((net.deadline - Date.now()) / 1000)) : -1;
    el.hidden = left < 0;
    if (left >= 0) { el.textContent = left + 's'; el.classList.toggle('low', left <= 10); }
  }, 250);

  // ---------- online ----------
  const api = (path) => '/api/rooms' + path;
  async function call(path, body) {
    const r = await fetch(api(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Server tidak menjawab.');
    return j;
  }
  function post(verb, body) {
    return call('/' + net.code + '/' + verb, Object.assign({ token: net.token }, body)).catch((e) => { $('lobbyNote').textContent = e.message; });
  }
  const tokenKey = (code) => 'dsmResetArenaRoom:' + code;

  function connect(code, token) {
    gen++;
    clearTimeout(aiTimer);
    if (net.es) net.es.close();
    Object.assign(net, { on: true, code, token, seat: -1, room: null, gameId: -1, deadline: 0 });
    try { sessionStorage.setItem(tokenKey(code), token); } catch (e) { /* storage diblokir */ }
    history.replaceState(null, '', '?room=' + code);
    $('roomChip').innerHTML = '<span class="lg">Ruang </span>' + esc(code);
    $('roomChip').hidden = $('btnLeaveGame').hidden = false;
    $('btnNew').hidden = true;
    net.es = new EventSource(api('/' + code + '/events?token=' + encodeURIComponent(token)));
    net.es.onmessage = (ev) => onMessage(JSON.parse(ev.data));
    net.es.onerror = () => {
      // 403/404 = token atau ruang sudah tidak berlaku; selain itu EventSource menyambung ulang sendiri
      if (!net.room) fetch(api('/' + code + '/events?token=' + encodeURIComponent(token))).then((r) => { if (r.status >= 400) leaveOnline('Ruang tidak ditemukan atau sudah ditutup.'); else r.body && r.body.cancel(); }).catch(() => {});
    };
  }

  function onMessage(m) {
    if (!net.on) return;
    if (m.closed) return leaveOnline('Ruang ditutup atau kamu dikeluarkan.');
    net.room = m.room;
    net.seat = m.you;
    net.deadline = m.remain ? Date.now() + m.remain : 0;
    if (!m.state) return renderLobby();
    if ($('dlgLobby').open) $('dlgLobby').close();
    S = m.state;
    if (m.room.gameId !== net.gameId) {
      net.gameId = m.room.gameId;
      if ($('dlgOver').open) $('dlgOver').close();
      resetView();
    }
    after(m.fx || []);
  }

  function renderLobby() {
    const r = net.room, host = r.host === net.seat, dlg = $('dlgLobby');
    const base = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && net.lanUrl ? net.lanUrl : location.origin;
    const url = base + '/?room=' + r.code;
    $('lobbyCode').textContent = r.code;
    $('lobbyUrl').textContent = url;
    $('lobbyUrl').href = url;
    const clsOpts = (cur) => Object.keys(E.CLASSES).map((k) => `<option value="${k}"${k === cur ? ' selected' : ''}>${E.CLASSES[k].name}</option>`).join('');
    $('lobbySeats').innerHTML = r.seats.map((s, i) => {
      const you = i === net.seat;
      const name = s.kind === 'open' ? 'Menunggu pemain…' : esc(s.name) + (you ? ' (kamu)' : '') + (i === r.host ? ' · host' : '');
      const sub = s.kind === 'open' ? NAMES[i] : `${NAMES[i]} · ${s.kind === 'cpu' ? 'CPU' : 'Manusia'} · ${E.CLASSES[s.cls].name}`;
      let ctl = '';
      if (you) ctl = `<select data-mycls>${clsOpts(s.cls)}</select>`;
      else if (host && s.kind === 'open') ctl = `<button class="btn" data-seat="${i}" data-kind="cpu">Isi CPU</button>`;
      else if (host) ctl = `<button class="btn ghost" data-seat="${i}" data-kind="open">${s.kind === 'cpu' ? 'Kosongkan' : 'Keluarkan'}</button>`;
      return `<div class="seat p${i}${s.kind === 'open' ? ' open' : ''}"><div><div class="nm">${name}</div><div class="sub">${sub}</div></div><div class="ctl">${ctl}</div></div>`;
    }).join('');
    const open = r.seats.filter((s) => s.kind === 'open').length;
    $('btnStart').hidden = !host;
    $('lobbyNote').textContent = host
      ? (open ? `Kursi kosong akan diisi CPU saat permainan dimulai (${open} kursi).` : 'Semua kursi terisi. Siap dimulai.')
      : 'Menunggu host memulai permainan…';
    if (!dlg.open) { for (const d of document.querySelectorAll('dialog[open]')) d.close(); dlg.showModal(); }
  }

  function leaveOnline(message) {
    if (net.es) net.es.close();
    try { sessionStorage.removeItem(tokenKey(net.code)); } catch (e) { /* storage diblokir */ }
    Object.assign(net, { on: false, es: null, room: null, seat: -1, gameId: -1, deadline: 0, code: '', token: '' });
    history.replaceState(null, '', location.pathname);
    $('roomChip').hidden = $('btnLeaveGame').hidden = true;
    $('btnNew').hidden = false;
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    start(lastCfg || quickCfg());
    if (message) { openSetup('online'); $('netErr').textContent = message; }
  }
  function quitRoom() {
    if (!net.on) return;
    post('cmd', { cmd: 'leave' }).then(() => { if (net.on) leaveOnline(''); });
  }

  $('lobbySeats').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-seat]');
    if (b) post('cmd', { cmd: 'seat', i: +b.dataset.seat, kind: b.dataset.kind });
  });
  $('lobbySeats').addEventListener('change', (ev) => { if (ev.target.matches('[data-mycls]')) post('cmd', { cmd: 'cls', cls: ev.target.value }); });
  $('btnStart').onclick = () => post('cmd', { cmd: 'start' });
  $('btnLeave').onclick = quitRoom;
  $('btnLeaveGame').onclick = quitRoom;
  $('dlgLobby').addEventListener('cancel', (ev) => ev.preventDefault());

  function netIdentity() {
    const name = $('netName').value.trim(), cls = $('netCls').value;
    try { localStorage.setItem('dsmResetArenaName', name); } catch (e) { /* storage diblokir */ }
    return { name, cls };
  }
  async function enter(fn) {
    $('netErr').textContent = '';
    try { const r = await fn(); $('dlgSetup').close(); connect(r.code, r.token); }
    catch (e) { $('netErr').textContent = e.message === 'Failed to fetch' ? 'Server tidak terjangkau.' : e.message; }
  }
  $('btnCreate').onclick = () => enter(() => call('', Object.assign(netIdentity(), { size: +$('netSize').value })));
  $('btnJoin').onclick = () => {
    const code = $('netCode').value.trim().toUpperCase();
    if (code.length !== 4) { $('netErr').textContent = 'Kode ruang terdiri dari 4 huruf.'; return; }
    enter(() => call('/' + code + '/join', netIdentity()));
  };

  // ---------- dialog ----------
  const setupRows = $('setupRows');
  const clsOpts = Object.keys(E.CLASSES).map((k) => `<option value="${k}">${E.CLASSES[k].name}</option>`).join('');
  setupRows.innerHTML = NAMES.map((n, i) =>
    `<div class="setuprow p${i}"><span class="nm">${n}</span>` +
    `<select data-type="${i}"><option value="human">Manusia</option><option value="cpu">CPU</option>` +
    (i >= 2 ? '<option value="none">Tidak ikut</option>' : '') + '</select>' +
    `<select data-cls="${i}">${clsOpts}</select></div>`).join('');
  ['human', 'human', 'none', 'none'].forEach((v, i) => { setupRows.querySelector(`[data-type="${i}"]`).value = v; });
  Object.keys(E.CLASSES).forEach((k, i) => { setupRows.querySelector(`[data-cls="${i}"]`).value = k; });
  $('clsDesc').innerHTML = Object.values(E.CLASSES).map((c) => `<b>${c.name}</b>: ${c.desc}`).join('<br>');
  $('netCls').innerHTML = clsOpts;
  try { $('netName').value = localStorage.getItem('dsmResetArenaName') || ''; } catch (e) { /* storage diblokir */ }

  // Mulai cepat: 1 orang lawan CPU
  const quick = Object.assign({ cls: 'builder', foes: 1, lvl: 0, fast: false }, store('quick') || {});
  function renderQuick() {
    $('clsCards').innerHTML = Object.keys(E.CLASSES).map((k) =>
      `<button type="button" class="ccard${quick.cls === k ? ' on' : ''}" data-q="cls" data-v="${k}" aria-pressed="${quick.cls === k}">${ICON[k]}<b>${E.CLASSES[k].name}</b><span>${E.describe(k, quick.foes > 1).desc}</span><span><i>Jurus ${E.JURUS[k].name}:</i> ${E.describe(k, quick.foes > 1).jurus}</span></button>`).join('');
    const seg = (id, key, list) => { $(id).innerHTML = list.map(([v, t]) => `<button type="button" class="${quick[key] === v ? 'on' : ''}" data-q="${key}" data-v="${v}" aria-pressed="${quick[key] === v}">${t}</button>`).join(''); };
    seg('segLvl', 'lvl', LEVELS.map((t, i) => [i, t]));
    seg('segFoes', 'foes', [[1, '1 lawan'], [2, '2 lawan'], [3, '3 lawan']]);
    seg('segFast', 'fast', [[false, 'Santai'], [true, 'Cepat']]);
  }
  function quickCfg() {
    const others = Object.keys(E.CLASSES).filter((k) => k !== quick.cls).sort(() => Math.random() - 0.5);
    return { players: [{ name: NAMES[0], cls: quick.cls, ai: false }].concat(others.slice(0, quick.foes).map((cls, i) => ({ name: NAMES[i + 1], cls, ai: true, lvl: quick.lvl }))) };
  }

  function readSetup() {
    const players = [];
    for (let i = 0; i < 4; i++) {
      const type = setupRows.querySelector(`[data-type="${i}"]`).value;
      if (type === 'none') continue;
      players.push({ name: NAMES[players.length], cls: setupRows.querySelector(`[data-cls="${i}"]`).value, ai: type === 'cpu', lvl: quick.lvl });
    }
    return { players };
  }
  function openSetup(tab) {
    const dlg = $('dlgSetup');
    for (const t of dlg.querySelectorAll('.tab')) t.classList.toggle('on', t.dataset.tab === tab);
    for (const pane of dlg.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== tab;
    $('netErr').textContent = '';
    if (!dlg.open) { dlg.showModal(); dlg.scrollTop = 0; }
  }
  $('dlgSetup').addEventListener('click', (ev) => {
    const t = ev.target.closest('.tab'), q = ev.target.closest('[data-q]');
    if (t) openSetup(t.dataset.tab);
    else if (q) {
      const v = q.dataset.v;
      quick[q.dataset.q] = q.dataset.q === 'cls' ? v : q.dataset.q === 'fast' ? v === 'true' : +v;
      store('quick', quick);
      cpuFast = quick.fast;
      Sfx.play('click');
      renderQuick();
    }
    else if (ev.target.closest('[data-close]')) $('dlgSetup').close();
  });
  renderQuick();
  cpuFast = quick.fast;
  $('btnNew').onclick = () => openSetup('cpu');
  $('quickForm').addEventListener('submit', () => start(quickCfg()));
  $('setupForm').addEventListener('submit', () => start(readSetup()));
  $('btnHelp').onclick = () => { $('dlgHelp').showModal(); $('dlgHelp').scrollTop = 0; };
  $('btnIntro').onclick = () => { $('dlgIntro').close(); openSetup('cpu'); };
  $('btnRules').onclick = () => { $('dlgIntro').close(); $('btnHelp').click(); };
  $('btnCloseHelp').onclick = () => $('dlgHelp').close();
  $('btnOverClose').onclick = () => $('dlgOver').close();
  $('btnAgain').onclick = () => { $('dlgOver').close(); if (net.on) post('cmd', { cmd: 'start' }); else start(lastCfg); };

  // Online hanya tersedia bila halaman disajikan oleh server.js
  const served = location.protocol.startsWith('http');
  const offline = 'Mode online tidak tersedia di versi ini. Kamu tetap bisa main lawan CPU, atau bergantian dengan teman di satu perangkat.';
  function noServer() {
    $('netNote').textContent = offline;
    $('btnCreate').disabled = $('btnJoin').disabled = true;
    $('netForm').hidden = true;
  }
  if (!served || /\.github\.io$/.test(location.hostname)) noServer();
  else fetch('/api/ping').then((r) => r.json()).then((j) => { net.lanUrl = (j.urls || [])[0] || ''; }).catch(noServer);

  setSoundLabel();
  start(quickCfg());

  const wanted = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  let saved = '';
  try { saved = wanted ? sessionStorage.getItem(tokenKey(wanted)) || '' : ''; } catch (e) { /* storage diblokir */ }
  if (served && wanted && saved) connect(wanted, saved);
  else if (served && wanted) { openSetup('online'); $('netCode').value = wanted; }
  else {
    let seen = false;
    try { seen = localStorage.getItem('dsmResetArenaHelp') === '1'; localStorage.setItem('dsmResetArenaHelp', '1'); } catch (e) { /* storage diblokir */ }
    if (!seen) $('dlgIntro').showModal(); else openSetup('cpu');
  }
})();
