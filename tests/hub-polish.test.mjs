// The final fix wave's smaller hub rules: each test pins one cleanup item of the 6a review (fix-wave.md Part 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startDevHub, devLogin } from './hub-helpers.mjs';

const require = createRequire(import.meta.url);

test('a touch flush whose transaction fails keeps its rows for the next flush', async () => {
  const h = await startDevHub();
  try {
    const a = await devLogin(h.url, 'an@example.com');
    const { db, touch } = h.hub.ctx;
    const user = db.getUserById(db.getIsland(a.islandId).user_id);
    touch.flush(true);
    const real = db.touchUsers;
    db.touchUsers = () => { throw new Error('disk full'); };
    h.clock.advance(3_600_000);
    touch.user(user.id);
    assert.throws(() => touch.flush(true));
    db.touchUsers = real;
    touch.flush(true);
    assert.equal(db.getUserById(user.id).last_seen_at, h.clock.t, 'written by the second flush');
  } finally { await h.close(); }
});
