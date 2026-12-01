'use strict';
// Owner notices (spec C3): stored in SQLite (data.js) and pushed as a `notice` event on the user's open streams.
//
// API: createNotices(ctx) -> {add(userId, kind, data), list(userId), read(userId, ids)}. ctx: {db, streams, deps}.
//   add      stores the notice; once the surrounding transaction (if any) commits, pushes {id, kind, data, at} with
//            streams.notice. A user that no longer exists gets nothing (null). Returns the id or null.
//   list     the unread notices, newest first, at most LIST_LIMIT: [{id, kind, data, at}]
//   read     marks ids (integers, at most MAX_READ) of this user read -> number marked
// kind: 'device_added' | 'removal_soon' | 'island_hidden' | 'island_unhidden' | 'island_renamed' | 'island_deleted' |
//       'island_granted' (the notices table's CHECK list). server.js sets ctx.notify = notices.add.

const LIST_LIMIT = 20;
const MAX_READ = 100;

function createNotices(ctx) {
  const { db, deps } = ctx;

  function add(userId, kind, data = null) {
    const at = deps.now();
    const id = db.addNotice(userId, kind, data, at);
    if (id == null) return null;
    db.afterCommit(() => {
      try { ctx.streams.notice(userId, { id, kind, data, at }); } catch { /* a stream write never undoes it */ }
    });
    return id;
  }

  const list = (userId) => db.listNotices(userId, { limit: LIST_LIMIT });

  function read(userId, ids) {
    const clean = [...new Set(ids)].filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, MAX_READ);
    return clean.length ? db.readNotices(userId, clean, deps.now()) : 0;
  }

  return { add, list, read };
}

module.exports = { createNotices, LIST_LIMIT, MAX_READ };
