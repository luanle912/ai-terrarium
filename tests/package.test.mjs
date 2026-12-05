import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { builtinModules, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const PKG = readJson('package.json');
const require_ = createRequire(import.meta.url);

// A scratch HOME for every child process: nothing here may touch ~/.claude-terrarium, the npm config or port 4317.
function tempEnv() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'terrarium-pkg-'));
  return { home, env: { ...process.env, HOME: home, USERPROFILE: home, npm_config_cache: path.join(home, '.npm'),
    npm_config_userconfig: path.join(home, '.npmrc'), npm_config_globalconfig: path.join(home, '.npmrc-global'),
    npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false' } };
}
const hasNpm = spawnSync('npm', ['--version'], { encoding: 'utf8' }).status === 0;

let packed;   // the paths `npm pack --dry-run` would put in the tarball
function packList() {
  if (packed) return packed;
  const { home, env } = tempEnv();
  try {
    const r = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    packed = JSON.parse(r.stdout)[0].files.map(f => f.path);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
  return packed;
}

test('package.json has no dependencies and no install-time scripts', () => {
  for (const k of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'scripts'])
    assert.ok(!PKG[k] || Object.keys(PKG[k]).length === 0, k);
});

test('package.json fields: scoped name, MIT, node >= 18, one bin, repository for provenance', () => {
  assert.match(PKG.name, /^@[a-z0-9-]+\/[a-z0-9-]+$/);
  assert.equal(PKG.license, 'MIT');
  assert.equal(PKG.engines.node, '>=18');
  assert.deepEqual(PKG.bin, { terrarium: 'bin/terrarium.js' });
  assert.deepEqual(PKG.repository, {
    type: 'git',
    url: 'git+https://github.com/luanle912/ai-terrarium.git',
  });
  assert.ok(fs.existsSync(path.join(ROOT, 'bin/terrarium.js')));
  assert.ok(PKG.files.includes('wallpaper/Resources'), 'wallpaper/build.sh copies Resources/Info.plist');
});

test('the package version equals the plugin version', () => {
  assert.equal(PKG.version, readJson('.claude-plugin/plugin.json').version);
});

test('npm pack --dry-run --json lists only the whitelisted paths and no test, tool, doc or hub file', { skip: !hasNpm && 'npm is not installed' }, () => {
  const files = packList();
  const allowed = [...PKG.files, 'package.json'];
  for (const f of files) {
    assert.ok(allowed.some(a => f === a || f.startsWith(a + '/')), `unexpected file in the package: ${f}`);
    assert.ok(!/^(tests|tools|docs|hub|deploy|\.github|\.superpowers|\.claude)\//.test(f), f);
    assert.ok(!/(^|\/)\.build\//.test(f) && !/(^|\/)build\//.test(f), `build output packed: ${f}`);
  }
  assert.ok(!files.includes('docs/release.md'), 'docs/release.md must not be packed');
  assert.ok(!files.some(f => f.startsWith('.github/')), '.github/ must not be packed');
  for (const must of ['bin/terrarium.js', 'server.js', 'package.json', 'hook/terrarium-hook.js', 'wallpaper/build.sh',
    'wallpaper/Package.swift', 'wallpaper/Resources/Info.plist', '.claude-plugin/plugin.json', 'LICENSE', 'README.md'])
    assert.ok(files.includes(must), `missing from the package: ${must}`);
  assert.ok(files.some(f => f.startsWith('wallpaper/Sources/')));
  assert.ok(files.some(f => f.startsWith('web/')));
});

// Module specifiers a source file loads: require('x'), import ... from 'x', import 'x', import('x'), export ... from 'x'.
// Only string literals: it does not see require(variable), createRequire(...)(x) or any other computed specifier.
function specifiers(src) {
  const out = [];
  const re = /\brequire\(\s*(['"`])([^'"`]+)\1\s*\)|\bimport\s*\(\s*(['"`])([^'"`]+)\3\s*\)|\b(?:import|export)\b[^'"`;()]*?\bfrom\s*(['"`])([^'"`]+)\5|\bimport\s*(['"`])([^'"`]+)\7/g;
  for (const m of src.matchAll(re)) out.push(m[2] ?? m[4] ?? m[6] ?? m[8]);
  return out;
}
const VENDORED_BROWSER_BUNDLES = ['web/vendor/react.js', 'web/vendor/react-dom.js'];
const BUILTINS = new Set(builtinModules);

test('the specifier scanner sees every form', () => {
  const src = `const a = require('fs'); import x from "./x.js"; import './side.js'; const m = await import('node:path');
export { y } from '../y.mjs'; import { z,\n w } from 'zlib';`;
  assert.deepEqual(specifiers(src), ['fs', './x.js', './side.js', 'node:path', '../y.mjs', 'zlib']);
});

test('no packed file requires a module outside node: and the package itself', { skip: !hasNpm && 'npm is not installed' }, () => {
  const files = new Set(packList());
  const bad = [];
  for (const f of files) {
    if (!/\.(js|mjs|cjs)$/.test(f)) continue;
    // web/vendor/*.js are minified browser bundles (UMD) loaded by <script>; their `require("react")` sits in a CommonJS
    // branch that never runs in a page or under node. Exempt exactly those, nothing else under web/.
    if (VENDORED_BROWSER_BUNDLES.includes(f)) continue;
    const dir = path.posix.dirname(f);
    for (const spec of specifiers(fs.readFileSync(path.join(ROOT, f), 'utf8'))) {
      if (spec.startsWith('node:') || BUILTINS.has(spec)) continue;
      if (spec.startsWith('./') || spec.startsWith('../')) {
        const target = path.posix.normalize(path.posix.join(dir, spec));
        const ok = [target, target + '.js', target + '.json', target + '/index.js'].some(c => files.has(c));
        if (!ok) bad.push(`${f}: ${spec} is not in the package`);
      } else bad.push(`${f}: ${spec} is neither a builtin nor a relative path`);
    }
  }
  assert.deepEqual(bad, []);
});

// Status, joined to nothing, from a scratch HOME: the output and the exit code are the same either way in.
function runStatus(args) {
  const { home, env } = tempEnv();
  try {
    const r = spawnSync(process.execPath, [...args, 'status'], { cwd: ROOT, env: { ...env, PORT: '0' }, encoding: 'utf8', timeout: 20000 });
    return { code: r.status, out: r.stdout, err: r.stderr };
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}

test('terrarium status runs through bin/terrarium.js with a temp HOME', () => {
  const r = runStatus(['bin/terrarium.js']);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Not joined to any hub\./);
});

test('node server.js <cmd> still works exactly as before', () => {
  const direct = runStatus(['server.js']), viaBin = runStatus(['bin/terrarium.js']);
  assert.equal(direct.code, 0, direct.err);
  assert.deepEqual(direct, viaBin);
  const { home, env } = tempEnv();
  try {
    const r = spawnSync(process.execPath, ['server.js', 'share'], { cwd: ROOT, env, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^share: removed/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('server.js exports cli: a number for a subcommand, without serving', async () => {
  const { cli } = require_('../server.js');
  assert.equal(typeof cli, 'function');
  // in-process: cli() reads the config dir from os.homedir(), so HOME points at a scratch dir for the call
  const { home } = tempEnv();
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = home; process.env.USERPROFILE = home;
  try {
    assert.equal(os.homedir(), home);
    assert.equal(await cli(['share']), 1);   // prints the "removed" line, binds nothing
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(home, { recursive: true, force: true });
  }
});

const PUBLISH_WORKFLOW = '.github/workflows/publish.yml';
const RELEASE_DOC = 'docs/release.md';

test('publish workflow uses OIDC trusted publishing without npm tokens', () => {
  const wfPath = path.join(ROOT, PUBLISH_WORKFLOW);
  assert.ok(fs.existsSync(wfPath), `${PUBLISH_WORKFLOW} is missing`);
  const wf = fs.readFileSync(wfPath, 'utf8');

  // No long-lived npm token env vars anywhere in the workflow (not even in comments).
  assert.doesNotMatch(wf, /NPM_TOKEN/);
  assert.doesNotMatch(wf, /NODE_AUTH_TOKEN/);
  assert.doesNotMatch(wf, /_authToken/);
  assert.doesNotMatch(wf, /\bregistry-url\s*:/);

  // Least-privilege OIDC permissions.
  assert.match(wf, /^\s*contents:\s*read\b/m);
  assert.match(wf, /^\s*id-token:\s*write\b/m);

  // Trigger on v* tags, run on GitHub-hosted runner with Node 24 and npm >= 11.5.1.
  assert.match(wf, /^\s*tags:\s*\n(?:\s*-\s*['"]?v\*['"]?)/m);
  assert.match(wf, /^\s*runs-on:\s*ubuntu-latest\b/m);
  assert.match(wf, /^\s*node-version:\s*['"]?24['"]?\s*$/m);
  assert.match(wf, /npm\s+--version/);
  assert.match(wf, /11\.5\.1/);
});

test('publish workflow verifies tag against package and plugin versions and runs tests before publish', () => {
  const wfPath = path.join(ROOT, PUBLISH_WORKFLOW);
  assert.ok(fs.existsSync(wfPath), `${PUBLISH_WORKFLOW} is missing`);
  const wf = fs.readFileSync(wfPath, 'utf8');

  // Pass github.ref_name via env:, never interpolate it directly inside a run: block.
  assert.match(wf, /^\s*[A-Z_]+:\s*\$\{\{\s*github\.ref_name\s*\}\}\s*$/m);
  for (const m of wf.matchAll(/^\s*run:\s*(?:\|\s*\n((?:[ \t]+.*\n?)*)|(.*)$)/gm)) {
    const body = (m[1] ?? m[2] ?? '');
    assert.doesNotMatch(body, /\$\{\{\s*github\.ref_name\s*\}\}/, 'github.ref_name must be passed via env, not interpolated in run:');
  }

  // Required steps in strict order: checkout -> version check -> test suite -> npm publish --access public.
  const checkoutIdx = wf.indexOf('actions/checkout@');
  const pkgVerIdx = wf.indexOf('package.json');
  const pluginVerIdx = wf.indexOf('.claude-plugin/plugin.json');
  const testIdx = wf.indexOf('node --test "tests/*.test.mjs"');
  const publishIdx = wf.indexOf('npm publish --access public');

  assert.ok(checkoutIdx >= 0, 'missing actions/checkout step');
  assert.ok(pkgVerIdx > checkoutIdx, 'missing package.json version check after checkout');
  assert.ok(pluginVerIdx > checkoutIdx, 'missing .claude-plugin/plugin.json version check after checkout');
  assert.ok(testIdx > pkgVerIdx && testIdx > pluginVerIdx, 'tests must run after tag/version verification');
  assert.ok(publishIdx > testIdx, 'node --test "tests/*.test.mjs" must run before npm publish --access public');
});

test('docs/release.md documents trusted publishing, 2FA/disallow-tokens, provenance verification and pinned versions', () => {
  const docPath = path.join(ROOT, RELEASE_DOC);
  assert.ok(fs.existsSync(docPath), `${RELEASE_DOC} is missing`);
  const doc = fs.readFileSync(docPath, 'utf8');

  assert.match(doc, /trusted publish/i);
  assert.match(doc, /Require two-factor authentication and disallow tokens/);
  assert.match(doc, /npm audit signatures/);
  assert.match(doc, /dist\.attestations/);
  assert.match(doc, /@latest/);
  assert.match(doc, /npx\s+<pkg>@<version>\s+connect/);
  assert.match(doc, /https:\/\/docs\.npmjs\.com\/trusted-publishers/);
  assert.match(doc, /https:\/\/docs\.npmjs\.com\/generating-provenance-statements/);
  assert.match(doc, /https:\/\/docs\.github\.com\/en\/actions\/publishing-packages\/publishing-nodejs-packages/);
});
