// Jalankan: node --test
const test = require('node:test'), assert = require('node:assert');
require('../engine.js');
const E = globalThis.Engine, C = Object.keys(E.CLASSES);
const game = (n, seed, lvl) => E.newGame({ seed, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, cls: C[(seed + i) % 4], ai: true, lvl })) });

for (const [n, lvl] of [[2, 0], [2, 1], [2, 2], [3, 2], [4, 1]]) test(`${n} pemain, tingkat ${lvl}: selalu selesai dan keadaannya sah`, () => {
  for (let g = 0; g < 8; g++) {
    const s = game(n, g * 31 + 5, lvl);
    let step = 0;
    while (s.phase !== 'over') {
      assert.ok(++step < 8000, 'macet');
      E.aiStep(s); s.fx = [];
      for (const p of s.players) {
        assert.ok(p.energy >= 0 && p.energy <= E.TUNE.energy);
        for (const k of E.ITEM_KEYS) assert.ok(p.inv[k] >= 0);
      }
      assert.ok(s.mp >= 0, 'langkah negatif');
    }
    assert.ok(s.round <= s.lastRound + 5 && s.winner >= 0 && ['putri', 'poin'].includes(s.winBy));
  }
});

test('saran tidak mengubah permainan dan selalu sah', () => {
  const s = game(2, 77, 2);
  for (let i = 0; i < 150 && s.phase !== 'over'; i++) {
    const before = JSON.stringify(s), a = E.suggest(s, s.turn);
    assert.strictEqual(JSON.stringify(s), before);
    assert.ok(a && E.act(s, s.turn, a), JSON.stringify(a));
    s.fx = [];
  }
});

test('petak kosong hanya bisa diseberangi di Babak Penentuan atau dengan Kilat', () => {
  const s = game(2, 3, 2), empty = s.cells.findIndex((c) => c.owner < 0);
  assert.strictEqual(E.stepCost(s, 0, empty), 0);
  s.players[0].glide = true; assert.strictEqual(E.stepCost(s, 0, empty), 1);
  s.players[0].glide = false; s.round = s.finalAt; assert.strictEqual(E.stepCost(s, 0, empty), E.TUNE.finalCost);
});

test('jurus butuh energi penuh dan menghabiskannya', () => {
  for (const cls of C) {
    const s = E.newGame({ seed: 9, players: [{ name: 'A', cls }, { name: 'B', cls: 'mage' }] });
    E.aiPlan(s, 0); E.aiPlan(s, 1);
    assert.strictEqual(E.act(s, s.turn, { t: 'jurus' }), false);
    s.players[0].energy = E.TUNE.energy;
    assert.ok(E.act(s, 0, { t: 'jurus' })); assert.strictEqual(s.players[0].energy, 0);
  }
});
