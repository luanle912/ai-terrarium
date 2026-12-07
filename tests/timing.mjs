// The suite's timing gates, read one way (tests/bfs-time.test.mjs first): a busy machine (the suite runs its files in
// parallel) can stretch any one run, so a gate never reads a single timing. Warm-up batches first (their numbers
// dropped), then a batch reads the median of nine samples, and a batch over the limit is measured again, up to three
// batches. Code really slower than the limit fails all three; a limit is never loosened to make a gate pass.
//   steady(sample, limit, opts) -> { ms, medians, ok, said }   sample() -> one timing in ms
//   await steadyAsync(sample, limit, opts)                      the same with sample() -> Promise<ms>
//     opts { warm = 2, samples = 9, batches = 3, strict = false }  strict: the median must be under the limit (<),
//                                                                  else at most the limit (<=)
//     ms the last batch's median (the one the gate reads), medians every batch's, said them in words
//   timed(fn) -> sample   one call of fn, timed
export const timed = fn => () => {
  const t0 = performance.now()
  fn()
  return performance.now() - t0
}

const median = ms => ms.sort((a, b) => a - b)[ms.length >> 1]
const verdict = (medians, limit, strict) => {
  const ms = medians.at(-1)
  return { ms, medians, ok: strict ? ms < limit : ms <= limit, said: `medians ${medians.map(v => v.toFixed(3))} ms` }
}

export function steady(sample, limit, { warm = 2, samples = 9, batches = 3, strict = false } = {}) {
  const batch = () => median(Array.from({ length: samples }, sample))
  for (let i = 0; i < warm; i++) batch()
  const medians = []
  for (let b = 0; b < batches; b++) {
    medians.push(batch())
    if (strict ? medians.at(-1) < limit : medians.at(-1) <= limit) break
  }
  return verdict(medians, limit, strict)
}

export async function steadyAsync(sample, limit, { warm = 2, samples = 9, batches = 3, strict = false } = {}) {
  const batch = async () => {
    const ms = []
    for (let i = 0; i < samples; i++) ms.push(await sample())
    return median(ms)
  }
  for (let i = 0; i < warm; i++) await batch()
  const medians = []
  for (let b = 0; b < batches; b++) {
    medians.push(await batch())
    if (strict ? medians.at(-1) < limit : medians.at(-1) <= limit) break
  }
  return verdict(medians, limit, strict)
}

// The cheapest of many samples after warm-ups, for a gate on what code costs when nothing else is running. Load only
// ever adds time to a sample, so the minimum of many reads the code's own cost where a median still carries the
// load; code really slower than the limit is slower in every sample, so it fails. (Gates on a median above.)
//   lowest(sample, limit, opts) -> { ms, ok, said }    opts { warm = 10, samples = 40 }
export function lowest(sample, limit, { warm = 10, samples = 40 } = {}) {
  for (let i = 0; i < warm; i++) sample()
  let ms = Infinity
  for (let i = 0; i < samples; i++) ms = Math.min(ms, sample())
  return { ms, ok: ms <= limit, said: `the lowest of ${samples} was ${ms.toFixed(3)} ms (limit ${limit} ms)` }
}
