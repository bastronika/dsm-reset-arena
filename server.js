// DSM Reset Arena — server multiplayer. Tanpa dependensi: `node server.js`
// Menyajikan berkas game + API ruang. Server memegang aturan (engine.js) sehingga klien tidak bisa curang;
// pembaruan dikirim lewat Server-Sent Events, aksi pemain lewat POST.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
require('./engine.js');
const E = globalThis.Engine;

const PORT = +process.env.PORT || 8765;
const ROOT = __dirname;
const PLAN_MS = 60000, TURN_MS = 90000, AWAY_MS = 30000, AI_MS = 650, IDLE_ROOM_MS = 15 * 60000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
const COLOR_NAMES = ['Kuning', 'Merah', 'Biru', 'Sian'];
const CLASS_KEYS = Object.keys(E.CLASSES);
const rooms = new Map();

const cleanName = (v, fallback) => String(v == null ? '' : v).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 14) || fallback;
const cleanCls = (v) => (Object.prototype.hasOwnProperty.call(E.CLASSES, v) ? v : 'builder');
const randomCls = () => CLASS_KEYS[crypto.randomInt(CLASS_KEYS.length)];
function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) code += abc[crypto.randomInt(abc.length)];
    if (!rooms.has(code)) return code;
  }
}
const openSeat = () => ({ kind: 'open', name: '', cls: 'builder', token: '', conns: new Set(), bot: false, awayTimer: null });

// ---------- ruang ----------
const isBot = (room, i) => room.seats[i].kind === 'cpu' || room.seats[i].bot;

function snapshot(room, seat) {
  const S = room.S;
  let state = null;
  if (S) {
    S.players.forEach((p, i) => { p.ai = isBot(room, i); });
    // pilihan balok lawan dirahasiakan sampai semua balok jatuh; seed disembunyikan agar balok berikut tak bisa ditebak
    state = Object.assign({}, S, { seed: 0, fx: [], plans: S.plans.map((p, i) => (i === seat ? p : null)) });
  }
  return {
    room: {
      code: room.code, host: room.host, gameId: room.gameId, started: !!S,
      seats: room.seats.map((s) => ({ kind: s.kind, name: s.name, cls: s.cls, online: s.conns.size > 0, bot: s.bot }))
    },
    you: seat,
    state,
    remain: S && S.phase !== 'over' && room.deadline ? Math.max(0, room.deadline - Date.now()) : 0
  };
}

function broadcast(room, fx) {
  room.touched = Date.now();
  room.seats.forEach((s, i) => {
    if (!s.conns.size) return;
    const data = 'data: ' + JSON.stringify(Object.assign(snapshot(room, i), { fx: fx || [] })) + '\n\n';
    for (const res of s.conns) res.write(data);
  });
}

function flush(room) {
  const S = room.S;
  let fx = [];
  if (S) { fx = S.fx; S.fx = []; }
  pump(room);
  if (S) { fx = fx.concat(S.fx); S.fx = []; }
  broadcast(room, fx);
}

// Jalankan CPU dan pasang tenggat giliran. Dipanggil setiap kali keadaan berubah.
function pump(room) {
  clearTimeout(room.timer);
  room.timer = null;
  const S = room.S;
  if (!S || S.phase === 'over') { room.deadline = 0; return; }

  if (S.phase === 'plan') {
    for (let i = 0; i < room.seats.length; i++) if (S.phase === 'plan' && isBot(room, i) && !S.planned[i]) E.aiPlan(S, i);
  }
  const key = room.gameId + ':' + S.round + ':' + S.phase + ':' + (S.phase === 'plan' ? '' : S.turn);
  if (key !== room.turnKey) {
    room.turnKey = key;
    room.deadline = Date.now() + (S.phase === 'plan' ? PLAN_MS : TURN_MS);
    room.aiSteps = 0;
  }
  if (S.phase !== 'plan' && isBot(room, S.turn)) {
    room.timer = setTimeout(() => {
      if (++room.aiSteps > 60) E.endTurn(S); else E.aiStep(S);
      flush(room);
    }, AI_MS);
    return;
  }
  room.timer = setTimeout(() => {
    // waktu habis: CPU mengambil alih langkah ini
    if (S.phase === 'plan') { for (let i = 0; i < room.seats.length; i++) if (S.phase === 'plan' && !S.planned[i]) E.aiPlan(S, i); }
    else { if (S.phase === 'place') E.skipPlace(S); E.endTurn(S); }
    flush(room);
  }, Math.max(50, room.deadline - Date.now()));
}

function startGame(room) {
  room.seats.forEach((s, i) => {
    if (s.kind === 'open') Object.assign(s, { kind: 'cpu', name: 'CPU ' + COLOR_NAMES[i], cls: randomCls() });
  });
  room.S = E.newGame({ players: room.seats.map((s, i) => ({ name: s.name, cls: s.cls, ai: isBot(room, i) })) });
  room.gameId++;
  room.turnKey = '';
  flush(room);
}

function closeRoom(room, notify) {
  clearTimeout(room.timer);
  for (const s of room.seats) {
    clearTimeout(s.awayTimer);
    for (const res of s.conns) { if (notify) res.write('data: ' + JSON.stringify({ closed: true }) + '\n\n'); res.end(); }
    s.conns.clear();
  }
  rooms.delete(room.code);
}

function vacate(room, i) {
  const s = room.seats[i];
  clearTimeout(s.awayTimer);
  for (const res of s.conns) { res.write('data: ' + JSON.stringify({ closed: true }) + '\n\n'); res.end(); }
  s.conns.clear();
  if (room.S) Object.assign(s, { kind: 'cpu', token: '', bot: false });   // di tengah permainan: digantikan CPU
  else room.seats[i] = openSeat();
}

// ---------- perintah ----------
function command(room, seat, body) {
  const me = room.seats[seat], S = room.S, host = seat === room.host;
  switch (body.cmd) {
    case 'act':
      if (!S || !E.act(S, seat, body.a)) return 'Aksi tidak sah.';
      break;
    case 'cls':
      if (S) return 'Permainan sudah dimulai.';
      me.cls = cleanCls(body.cls);
      break;
    case 'seat': {
      const i = body.i | 0, t = room.seats[i];
      if (!host || S) return 'Hanya host yang bisa mengatur kursi sebelum mulai.';
      if (!t || i === seat) return 'Kursi tidak sah.';
      if (t.kind === 'human') vacate(room, i);
      if (body.kind === 'cpu') Object.assign(room.seats[i], { kind: 'cpu', name: 'CPU ' + COLOR_NAMES[i], cls: body.cls ? cleanCls(body.cls) : randomCls() });
      else room.seats[i] = openSeat();
      break;
    }
    case 'start':
      if (!host) return 'Hanya host yang bisa memulai.';
      if (S && S.phase !== 'over') return 'Permainan sedang berjalan.';
      startGame(room);
      return null;
    case 'leave':
      if (host) { closeRoom(room, true); return null; }
      vacate(room, seat);
      break;
    default:
      return 'Perintah tidak dikenal.';
  }
  flush(room);
  return null;
}

// ---------- HTTP ----------
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '', big = false;
    req.on('data', (c) => { data += c; if (data.length > 20000) { big = true; req.destroy(); } });
    req.on('end', () => { try { resolve(big ? null : JSON.parse(data || '{}')); } catch (e) { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    // 169.254.x.x = alamat otomatis tanpa jaringan; tidak bisa dipakai perangkat lain
    if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(`http://${a.address}:${PORT}`);
  }
  return out;
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean);   // api, rooms, CODE, verb
  if (parts[1] === 'ping') return send(res, 200, { ok: true, urls: lanUrls() });
  if (parts[1] !== 'rooms') return send(res, 404, { error: 'Tidak ditemukan.' });

  if (parts.length === 2 && req.method === 'POST') {
    const b = await readBody(req);
    if (!b) return send(res, 400, { error: 'Permintaan tidak sah.' });
    if (rooms.size >= 500) return send(res, 503, { error: 'Server penuh.' });
    const size = Math.min(4, Math.max(2, b.size | 0));
    const room = { code: newCode(), seats: [], host: 0, S: null, gameId: 0, timer: null, deadline: 0, turnKey: '', aiSteps: 0, touched: Date.now() };
    for (let i = 0; i < size; i++) room.seats.push(openSeat());
    Object.assign(room.seats[0], { kind: 'human', name: cleanName(b.name, COLOR_NAMES[0]), cls: cleanCls(b.cls), token: crypto.randomBytes(16).toString('hex') });
    rooms.set(room.code, room);
    return send(res, 200, { code: room.code, token: room.seats[0].token, seat: 0 });
  }

  const room = rooms.get(String(parts[2] || '').toUpperCase());
  if (!room) return send(res, 404, { error: 'Ruang tidak ditemukan.' });
  const seatOf = (token) => (token ? room.seats.findIndex((s) => s.kind === 'human' && s.token === token) : -1);

  if (parts[3] === 'join' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b) return send(res, 400, { error: 'Permintaan tidak sah.' });
    if (room.S) return send(res, 409, { error: 'Permainan di ruang ini sudah dimulai.' });
    const i = room.seats.findIndex((s) => s.kind === 'open');
    if (i < 0) return send(res, 409, { error: 'Ruang sudah penuh.' });
    Object.assign(room.seats[i], { kind: 'human', name: cleanName(b.name, COLOR_NAMES[i]), cls: cleanCls(b.cls), token: crypto.randomBytes(16).toString('hex') });
    flush(room);
    return send(res, 200, { code: room.code, token: room.seats[i].token, seat: i });
  }

  if (parts[3] === 'events' && req.method === 'GET') {
    const seat = seatOf(url.searchParams.get('token'));
    if (seat < 0) return send(res, 403, { error: 'Token tidak sah.' });
    const s = room.seats[seat];
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    s.conns.add(res);
    clearTimeout(s.awayTimer);
    const wasBot = s.bot;
    s.bot = false;
    if (wasBot) pump(room);
    broadcast(room, []);
    req.on('close', () => {
      s.conns.delete(res);
      if (room.seats[seat] !== s || s.kind !== 'human' || s.conns.size) return;
      // koneksi putus: beri waktu untuk kembali, lalu CPU menggantikan sementara
      if (room.S) s.awayTimer = setTimeout(() => { s.bot = true; flush(room); }, AWAY_MS);
      if (rooms.has(room.code)) broadcast(room, []);
    });
    return;
  }

  if (parts[3] === 'cmd' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b) return send(res, 400, { error: 'Permintaan tidak sah.' });
    const seat = seatOf(b.token);
    if (seat < 0) return send(res, 403, { error: 'Token tidak sah.' });
    const err = command(room, seat, b);
    return err ? send(res, 400, { error: err }) : send(res, 200, { ok: true });
  }
  send(res, 404, { error: 'Tidak ditemukan.' });
}

function serveFile(res, url) {
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || !MIME[path.extname(file)] || path.basename(file) === 'server.js') { res.writeHead(404); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  if (url.pathname.startsWith('/api/')) return api(req, res, url).catch(() => { if (!res.headersSent) send(res, 500, { error: 'Kesalahan server.' }); });
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  serveFile(res, url);
});

setInterval(() => {
  for (const room of rooms.values()) {
    for (const s of room.seats) for (const res of s.conns) res.write(': ping\n\n');
    if (Date.now() - room.touched > IDLE_ROOM_MS && room.seats.every((s) => !s.conns.size)) closeRoom(room, false);
  }
}, 20000).unref();

server.listen(PORT, () => {
  console.log(`DSM Reset Arena berjalan di http://localhost:${PORT}`);
  for (const u of lanUrls()) console.log(`  jaringan lokal: ${u}`);
});
