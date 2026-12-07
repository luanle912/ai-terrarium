// The recent projects, names only: one per folder of the session history under CLAUDE_DIR (~/.claude/projects/<dir>/…),
// most recent first, at most `max`. They fill the Build mode's Zone tool when no session is open (the page's list is
// the open sessions' projects, then these). Fed by the server's own scan (it already stats every transcript), so there
// is no extra walk: begin(), note(file, mtimeMs) for each transcript, end(). A project's name is read once from the
// head of its newest transcript (its first cwd, named as lib/status.js projectOf names a session's), and kept while
// that file stays the newest. Never a path: only names; nothing from outside `root`.
const fs = require('fs'), path = require('path');
const { projectOf } = require('./status.js');

const NAME_MAX = 64;   // LayoutSchema.PROJECT_MAX: a longer name would be refused in the layout document
const HEAD = 64 * 1024;

function cwdOfHead(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(HEAD), n = fs.readSync(fd, buf, 0, HEAD, 0);
    for (const l of buf.toString('utf8', 0, n).split('\n')) {
      if (!l.includes('"cwd"')) continue;
      try { const e = JSON.parse(l); if (e && typeof e.cwd === 'string' && e.cwd) return e.cwd; } catch {}
    }
  } catch {} finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  return null;
}

function createRecentProjects({ root, max = 20, readCwd = cwdOfHead } = {}) {
  const base = path.resolve(root);
  let cur = new Map(), out = [];       // dir -> { file, mtime } being collected; the list of the last end()
  const names = new Map();             // file -> name | null, for the newest file of each dir
  return {
    begin() { cur = new Map(); },
    note(file, mtimeMs) {
      const rel = path.relative(base, file);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
      const parts = rel.split(path.sep);
      if (parts.length < 2) return;     // a file directly in root belongs to no project folder
      const dir = parts[0], o = cur.get(dir);
      if (!o || mtimeMs > o.mtime) cur.set(dir, { file, mtime: mtimeMs });
    },
    end() {
      const top = [...cur.values()].sort((a, b) => b.mtime - a.mtime), keep = new Set(), seen = new Set(), list = [];
      for (const o of top) {
        if (list.length >= max) break;
        keep.add(o.file);
        if (!names.has(o.file)) { const c = readCwd(o.file); names.set(o.file, c ? projectOf(c) || null : null); }
        const name = names.get(o.file);
        if (!name || name.length > NAME_MAX || seen.has(name)) continue;
        seen.add(name); list.push(name);
      }
      for (const f of names.keys()) if (!keep.has(f)) names.delete(f);
      out = list;
    },
    list() { return out; },
  };
}

module.exports = { createRecentProjects, NAME_MAX };
