import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createLimiter } = require('../hub/limits.js');

test('take keeps the old behaviour for rate and burst', () => {
  const l = createLimiter({ rate: 1, burst: 2 });
  assert.equal(l.take('k', 0), true);
  assert.equal(l.take('k', 0), true);
  assert.equal(l.take('k', 0), false);
  assert.equal(l.take('other', 0), true);
  assert.equal(l.take('k', 1000), true);
  assert.equal(l.take('k', 1000), false);
});

test('a blocked key stays blocked while 100 000 other keys arrive', () => {
  const l = createLimiter({ rate: 1, burst: 1, maxKeys: 50000 });
  assert.equal(l.take('bad', 0), true);
  assert.equal(l.take('bad', 0), false);
  const t0 = Date.now();
  for (let i = 0; i < 100000; i++) {
    l.take('o' + i, 0);
    if (i % 1000 === 0) assert.equal(l.take('bad', 0), false); // in use, so never the LRU
  }
  assert.equal(l.take('bad', 0), false);
  assert.ok(Date.now() - t0 < 2000, 'eviction must be cheap');
});

test('size never exceeds maxKeys', () => {
  const l = createLimiter({ rate: 1, burst: 1, maxKeys: 100 });
  for (let i = 0; i < 1000; i++) { l.take('k' + i, 0); assert.ok(l.size() <= 100); }
  assert.equal(l.size(), 100);
});

test('the least recently used key is the one dropped', () => {
  const l = createLimiter({ rate: 0.001, burst: 1, maxKeys: 3 });
  l.take('a', 0); l.take('b', 0); l.take('c', 0); // all drained
  l.take('a', 1); // a is now the freshest; b is the LRU
  l.take('d', 2); // full: b goes
  assert.equal(l.take('a', 3), false);
  assert.equal(l.take('c', 3), false);
  assert.equal(l.take('b', 3), true); // forgotten, so a fresh bucket
});

test('keys that have refilled go before the least recently used', () => {
  const l = createLimiter({ rate: 1, burst: 1, maxKeys: 3 });
  l.take('a', 900); // the LRU key, drained at 900: by 1000 it holds 0.1 token, not refilled
  l.take('b', 0); // newer in the map, but drained at 0: refilled by 1000
  l.take('c', 1000);
  l.take('f', 1000); // full: b (refilled) goes, not a (the LRU, still drained)
  assert.equal(l.size(), 3);
  assert.equal(l.take('a', 1000), false, 'the drained LRU key is kept');
  assert.equal(l.take('c', 1000), false);
});

test('a limiter without room for one key is refused at creation', () => {
  for (const maxKeys of [0, -1, NaN, 0.5, Infinity]) {
    assert.throws(() => createLimiter({ rate: 1, burst: 1, maxKeys }), /maxKeys/, String(maxKeys));
  }
});

test('peek says whether take would pass, and takes nothing', () => {
  const l = createLimiter({ rate: 1, burst: 2 });
  assert.equal(l.peek('a', 0), true);
  assert.equal(l.size(), 0, 'nothing stored');
  l.take('a', 0); l.take('a', 0);
  assert.equal(l.peek('a', 0), false);
  assert.equal(l.peek('a', 999), false);
  assert.equal(l.peek('a', 1000), true);
  assert.equal(l.peek('a', 1000), true, 'still: peek took nothing');
  assert.equal(l.take('a', 1000), true);
  assert.equal(l.take('a', 1000), false);
});
