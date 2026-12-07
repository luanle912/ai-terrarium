import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'hooks');
const files = [];
for (const vendor of ['claude', 'codex']) {
  for (const f of fs.readdirSync(path.join(root, vendor)).filter(n => n.endsWith('.json'))) {
    files.push({ vendor, name: f, full: path.join(root, vendor, f) });
  }
}

function strings(v, key, out = []) {
  if (typeof v === 'string') out.push([key, v]);
  else if (Array.isArray(v)) v.forEach(x => strings(x, key, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, k, out);
  return out;
}

test('there are fixtures for both agents', () => {
  assert.equal(files.filter(f => f.vendor === 'claude').length, 10);
  assert.equal(files.filter(f => f.vendor === 'codex').length, 9);
});

for (const f of files) {
  test(`${f.vendor}/${f.name} parses and names its own event`, () => {
    const data = JSON.parse(fs.readFileSync(f.full, 'utf8'));
    assert.equal(data.hook_event_name, f.name.replace(/\.json$/, ''));
    assert.equal(typeof data.session_id, 'string');
  });

  test(`${f.vendor}/${f.name} holds no real path, name or long text`, () => {
    const data = JSON.parse(fs.readFileSync(f.full, 'utf8'));
    for (const [key, s] of strings(data)) {
      for (const bad of ['/Users/', 'kham', '/private/tmp', 'claude-501']) {
        assert.ok(!s.includes(bad), `${key} contains ${bad}`);
      }
      if (key !== 'hook_event_name') assert.ok(s.length <= 40, `${key} is longer than 40 characters`);
    }
  });
}
