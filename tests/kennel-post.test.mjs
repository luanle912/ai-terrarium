// PO 01/12/2026: a street lamp behind a kennel showed only its head. The lamp stood on the cell straight behind the
// kennel on screen, (x - 1, y - 1): its cell wholly behind the kennel's, so drawn first (right), and the kennel's
// 26 px picture covered the post's lower half, the glass sitting on the ridge. fit.behind (web/layout-rules-hide.js)
// refuses a lamp or a zone sign there while placed or dragged (the ghost), and a kennel moved so that one stands there;
// the other cells round a kennel (the post shows whole) and a tree (its crown over the roof) pass. A document saved so
// (the PO's own island) is only warned in check(), warn.behind: Done and the server take it. The draw order too.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { loadWeb } from './web.mjs'
import { loadI18n } from './load-i18n.mjs'
import { town } from '../tools/fixtures/town-layout.js'
import { terrain } from '../tools/fixtures/terrain-layout.js'

loadI18n('vi')
globalThis.React ??= { createElement: () => null }
const { LayoutBuild } = loadWeb('layout-build')
const { LayoutDefault } = loadWeb('layout-default')
const { LayoutRules } = loadWeb('layout-rules')
const { BuildOrder } = loadWeb('build-order')
const { EditText } = loadWeb('edit-text')
const { I18n } = loadWeb('i18n')

// the default with its three kennels on the open lawn at (37, 8..10), as in the PO's picture
const KX = 37,
  KY = 8
function doc(extra = [], at = [KX, KY]) {
  const d = LayoutDefault.make()
  d.items
    .filter(i => i.d === 'block.kennel')
    .forEach((k, i) => {
      k.x = at[0]
      k.y = at[1] + i
    })
  extra.forEach(([dd, x, y], i) => d.items.push({ d: dd, id: 't.' + i, x, y }))
  return d
}
const behind = list => list.filter(q => q.code === 'fit.behind')
const either = list => list.filter(q => q.code === 'fit.behind' || q.code === 'warn.behind')
const AROUND = [
  [-1, -1],
  [-1, 0],
  [0, -1],
  [-1, 1],
  [1, -1],
  [1, 0],
  [0, 1],
  [1, 1],
]

test('the PO case, saved: a lamp straight behind the blue kennel is drawn before it, warn.behind, no reject', async () => {
  // (the blue kennel is at (37, 9): (36, 8) is its (x - 1, y - 1))
  const d = doc([['lamp', KX - 1, KY]]),
    B = LayoutBuild.build(d),
    // (a kennel is drawn as its one part, '<id>#0')
    pos = id => B.draw.pos.get(id.startsWith('kennel') ? id + '#0' : id)
  assert.ok(pos('t.0') < pos('kennel.1'), 'the lamp before the blue kennel: the draw order is right')
  assert.ok(pos('t.0') < pos('kennel.0'), 'and before the red one')
  const all = LayoutRules.check(d, B),
    q = either(all)
  assert.deepEqual(all.filter(i => i.cls === 'reject'), [], 'nothing refused')
  assert.equal(q.length, 1, JSON.stringify(q))
  assert.deepEqual(q[0], {
    code: 'warn.behind',
    cls: 'warn',
    id: 't.0',
    key: 'rules.warn.behind',
    cells: [[KX - 1, KY]],
    args: { with: ['kennel.1'] },
  })
  assert.equal(LayoutRules.RULES['fit.behind'], 'reject')
  assert.equal(LayoutRules.RULES['warn.behind'], 'warn')
  for (const k of ['fit.behind', 'warn.behind']) {
    assert.equal(EditText.issue({ code: k }), I18n.tr('rules.' + k))
    assert.notEqual(I18n.tr('rules.' + k), 'rules.' + k)
  }
  // the server takes it as a draft and as a document (Done)
  const { createRequire } = await import('node:module')
  const fs = await import('node:fs'),
    os = await import('node:os'),
    path = await import('node:path')
  const { createLayoutStore } = createRequire(import.meta.url)('../lib/layout-store.js')
  const s = await createLayoutStore(fs.mkdtempSync(path.join(os.tmpdir(), 'terr-behind-')))
  const draft = await s.putDraft(d, { tab: 'A', baseRev: 0 })
  assert.equal(draft.ok, true, 'the draft taken: ' + JSON.stringify(draft))
  const put = await s.put(d, 0, { tab: 'A' })
  assert.equal(put.ok, true, 'Done saves it: ' + JSON.stringify(put))
})

test('placing or dragging one there is still refused, in red with the reason (fit.behind)', () => {
  const B = LayoutBuild.build(doc()),
    // a new lamp, and the default's lamp at (28, 12) dragged there: (36, 8) is the blue kennel's (x - 1, y - 1)
    add = behind(LayoutRules.fits(B, { d: 'lamp', x: KX - 1, y: KY, f: 0 })),
    move = behind(LayoutRules.fits(B, { id: 'lamp.28.12', d: 'lamp', x: KX - 1, y: KY, f: 0 }))
  assert.deepEqual(add.map(q => [q.cls, q.id, q.cells]), [['reject', null, [[KX - 1, KY]]]])
  assert.deepEqual(move.map(q => [q.cls, q.id]), [['reject', 'lamp.28.12']])
})

test('fits(): a lamp or a zone sign only on the cell straight behind a kennel; a tree, a bush pass', () => {
  const B = LayoutBuild.build(doc([], [KX, KY])),
    // the green kennel at (37, 10): its cells round it (the red and blue ones are on its -y side)
    [x, y] = [KX, KY + 2]
  for (const d of ['lamp', 'sign.zone'])
    for (const [dx, dy] of AROUND) {
      if (dx === 0 && dy === -1) continue // the blue kennel's own cell
      const q = behind(LayoutRules.fits(B, { d, x: x + dx, y: y + dy, f: 0 })),
        want = dx === -1 && dy === -1 ? 1 : 0
      // ((x, y - 1) and (x - 1, y - 2) are the blue kennel's: (x - 1, y - 2) is its straight-behind cell too)
      const alsoBlue = dx === -1 && dy === -1
      assert.equal(q.length, want, `${d} at ${dx},${dy}: ${JSON.stringify(q)}`)
      if (alsoBlue) {
        assert.deepEqual(q[0].cells, [[x - 1, y - 1]])
        assert.deepEqual(q[0].args, { with: ['kennel.2'] })
      }
    }
  for (const d of ['tree', 'bush'])
    assert.deepEqual(behind(LayoutRules.fits(B, { d, x: x - 1, y: y - 1, f: 0 })), [], d)
})

test('fits(): a kennel moved or placed so that a lamp stands straight behind it is refused', () => {
  const d = doc([['lamp', 37, 4]]),
    B = LayoutBuild.build(d)
  // the lamp at (37, 4): a kennel at (38, 5) has it straight behind, moved there or new
  const moved = behind(LayoutRules.fits(B, { id: 'kennel.0', d: 'block.kennel', x: 38, y: 5, f: 0 }))
  assert.deepEqual(
    moved.map(q => [q.id, q.cells, q.args]),
    [['kennel.0', [[37, 4]], { with: ['t.0'] }]],
  )
  assert.equal(behind(LayoutRules.fits(B, { d: 'block.kennel', x: 38, y: 5, f: 0 }))[0]?.id, null)
  for (const [dx, dy] of AROUND.filter(([a, b]) => a !== -1 || b !== -1))
    assert.deepEqual(
      behind(LayoutRules.fits(B, { id: 'kennel.0', d: 'block.kennel', x: 37 - dx, y: 4 - dy, f: 0 })),
      [],
      `${dx},${dy}`,
    )
})

test('a tall thin piece next to a kennel: the draw order puts the one behind first on every side', () => {
  for (const d of ['lamp', 'sign.zone', 'tree'])
    for (const [dx, dy] of AROUND) {
      if (dx === 0 && dy === -1) continue
      const B = LayoutBuild.build(doc([[d, KX + dx, KY + 2 + dy]])),
        p = B.draw.pos,
        back = dx < 0 || dy < 0,
        front = dx > 0 || dy > 0
      if (back && !front) assert.ok(p.get('t.0') < p.get('kennel.2#0'), `${d} ${dx},${dy} behind`)
      if (front && !back) assert.ok(p.get('t.0') > p.get('kennel.2#0'), `${d} ${dx},${dy} in front`)
    }
})

test('the named islands hold no post straight behind a kennel', () => {
  const NAMED = [
    [LayoutDefault.make(), {}],
    [LayoutDefault.blank('s'), { own: true }],
    [LayoutDefault.blank('l'), { own: true }],
    [town('s'), { own: true }],
    [town('m'), { own: true }],
    [town('l'), { own: true }],
    [terrain('s'), { own: true }],
    [terrain('l'), { own: true }],
  ]
  for (const [d, o] of NAMED) assert.deepEqual(either(LayoutRules.check(d, LayoutBuild.build(d, o))), [])
})
