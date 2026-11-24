// FW3 fix round (bubbles' de-overlap): BubbleLogic.spread run 2,000,000 times over 12 bubbles allocates nothing; prints
// the heap's growth in bytes over the last 2,000,000 runs after a gc (run with --expose-gc).
import { loadWeb } from '../web.mjs'
const { BubbleLogic } = loadWeb('bubble-logic')
const n = 12, x = new Float64Array(n), y = new Float64Array(n), w = new Float64Array(n), h = new Float64Array(n)
const fill = () => { for (let i = 0; i < n; i++) (x[i] = 100 + (i % 3) * 20), (y[i] = 200), (w[i] = 80), (h[i] = 14) }
for (let k = 0; k < 20000; k++) (fill(), BubbleLogic.spread(n, x, y, w, h, 2, 3))
const round = k => { for (let i = 0; i < k; i++) (fill(), BubbleLogic.spread(n, x, y, w, h, 2, 3)) }
round(200000)
globalThis.gc()
const before = process.memoryUsage().heapUsed
round(2000000)
globalThis.gc()
process.stdout.write(String(process.memoryUsage().heapUsed - before))
