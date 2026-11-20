// The pure parts of tools/golden.mjs (tests/golden-keys.test.mjs): what each image of a scene is called, and how a
// run lines up with what was recorded.

// A prop sprite is named by its place, not by its index in the bake: `props/<x>,<y>`, (x, y) the tile renderProps
// gives it (web/sky-island.js). Two at one tile keep the first name and then `#2`, `#3`, ... in draw order, so a bake
// that draws them in another order shows only the ones whose place changed.
export function propKeys(props) {
  const seen = new Map()
  return props.map(({ x, y }) => {
    const at = `props/${x},${y}`, n = (seen.get(at) || 0) + 1
    seen.set(at, n)
    return n === 1 ? at : `${at}#${n}`
  })
}

// Each image of a scene as [name, png], in a fixed order: the fresh ClaudeOffice's canvas, its two sky canvases, its
// island bake, its props by place, then (when there) the booted page's own three canvases.
export function imagesOf(shot) {
  const keys = propKeys(shot.props)
  return [['scene', shot.scene], ['back', shot.back], ['front', shot.front], ['island', shot.island],
    ...shot.props.map((q, i) => [keys[i], q.png]),
    ...(shot.boot ? [['boot', shot.boot.scene], ['boot-back', shot.boot.back], ['boot-front', shot.boot.front]] : [])]
}

// What a scene's images are against what was recorded: names in `want` (name → hash) and `now` (names), each
// 'gone' (recorded, not drawn now), 'new' (drawn now, not recorded) or 'both' (to compare).
export function lineUp(want, now) {
  const out = new Map()
  for (const k of Object.keys(want)) out.set(k, now.includes(k) ? 'both' : 'gone')
  for (const k of now) if (!out.has(k)) out.set(k, 'new')
  return out
}

// Scenes recorded but not drawn in this run, and drawn but not recorded: either fails a check.
export function sceneGaps(recorded, drawn) {
  return { missing: recorded.filter(s => !drawn.includes(s)), extra: drawn.filter(s => !recorded.includes(s)) }
}
