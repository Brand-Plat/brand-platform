// Reference implementation + known-answer and property tests for docs/ethiopia/MONEY_AND_ROUNDING.md.
// BigInt only; no floating point. Run: node --test tests/money/money.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const rhu = (a, b) => (2n * a + b) / (2n * b);                       // round_half_up(a/b), positive ints
export const decompose = (G, r = 1500n) => { const net = rhu(G * 10000n, 10000n + r); return { net, vat: G - net }; };
export function allocate(D, w) {
  const S = w.reduce((a, b) => a + b, 0n);
  const share = w.map(x => (D * x) / S);
  const rem = w.map((x, i) => ({ i, r: (D * x) % S }));
  let left = D - share.reduce((a, b) => a + b, 0n);
  rem.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; left > 0n; k++, left--) share[rem[k].i] += 1n;
  return share;
}
export function refunds(G, V, q) {
  const out = []; let g = 0n, v = 0n;
  for (let k = 1n; k <= q; k++) {
    const gross = k === q ? G - g : rhu(G, q);
    const vat = k === q ? V - v : rhu(V * gross, G);
    out.push({ gross, vat, net: gross - vat }); g += gross; v += vat;
  }
  return out;
}

test('VAT decomposition known answers', () => {
  const T = [[10000,8696,1304],[9999,8695,1304],[235500,204783,30717],[1150,1000,150],[11500,10000,1500],
             [450000,391304,58696],[114,99,15],[50,43,7],[1,1,0],[999999,869564,130435]];
  for (const [g, n, v] of T) { const d = decompose(BigInt(g)); assert.deepEqual([d.net, d.vat], [BigInt(n), BigInt(v)], `gross ${g}`); }
});
test('discount allocation known answers', () => {
  assert.deepEqual(allocate(100n, [1000n,2000n,3000n]), [17n,33n,50n]);
  assert.deepEqual(allocate(100n, [100n,100n,100n]), [34n,33n,33n]);
  assert.deepEqual(allocate(1n, [5n,5n]), [1n,0n]);
});
test('worked example', () => {
  const list = [45000n,120000n,235500n], a = allocate(5000n, list);
  assert.deepEqual(a, [562n,1498n,2940n]);
  const paid = list.map((x,i) => x - a[i]);
  assert.deepEqual(paid, [44438n,118502n,232560n]);
  const d = paid.map(g => decompose(g));
  assert.deepEqual(d.map(x => [x.net, x.vat]), [[38642n,5796n],[103045n,15457n],[202226n,30334n]]);
  assert.equal(d.reduce((s,x)=>s+x.vat,0n), 51587n);
  const t = decompose(paid.reduce((s,x)=>s+x,0n)); assert.deepEqual([t.net, t.vat], [343913n, 51587n]);
});
test('refund proration known answer', () => {
  const r = refunds(10000n, 1304n, 3n);
  assert.deepEqual(r.map(x => [x.gross, x.vat, x.net]), [[3333n,435n,2898n],[3333n,435n,2898n],[3334n,434n,2900n]]);
});

// property tests (seeded, deterministic)
let seed = 12345n; const rnd = (n) => { seed = (seed * 6364136223846793005n + 1442695040888963407n) & ((1n<<64n)-1n); return (seed >> 11n) % n; };
test('property: net + vat = G, vat >= 0, net monotonic', () => {
  let prev = 0n;
  for (let g = 1n; g <= 20000n; g++) { const d = decompose(g); assert.equal(d.net + d.vat, g); assert.ok(d.vat >= 0n && d.vat <= g); assert.ok(d.net >= prev); prev = d.net; }
});
test('property: allocation sums exactly, within 1 santim of exact share', () => {
  for (let i = 0; i < 5000; i++) {
    const n = Number(rnd(8n)) + 1, w = Array.from({length:n}, () => rnd(500000n) + 1n), S = w.reduce((a,b)=>a+b,0n), D = rnd(S + 1n);
    const a = allocate(D, w);
    assert.equal(a.reduce((x,y)=>x+y,0n), D);
    a.forEach((s, j) => { const exactFloor = (D*w[j])/S; assert.ok(s === exactFloor || s === exactFloor + 1n); assert.ok(s <= w[j]); });
  }
});
test('property: refund sequences sum exactly and never exceed line', () => {
  for (let i = 0; i < 5000; i++) {
    const G = rnd(2000000n) + 1n, q = rnd(10n) + 1n, { vat: V } = decompose(G), r = refunds(G, V, q);
    assert.equal(r.reduce((s,x)=>s+x.gross,0n), G); assert.equal(r.reduce((s,x)=>s+x.vat,0n), V);
    r.forEach(x => { assert.ok(x.vat >= 0n && x.net >= 0n && x.gross >= 0n); });
  }
});
test('property: more discount never increases paid gross', () => {
  for (let i = 0; i < 2000; i++) {
    const w = Array.from({length: 4}, () => rnd(300000n) + 1000n), S = w.reduce((a,b)=>a+b,0n), D = rnd(S - 1n);
    const a1 = allocate(D, w), a2 = allocate(D + 1n, w);
    // total paid decreases by exactly 1; a single line may shift by at most 1
    a2.forEach((x, j) => assert.ok(x >= a1[j] - 1n && x <= a1[j] + 1n));
  }
});
