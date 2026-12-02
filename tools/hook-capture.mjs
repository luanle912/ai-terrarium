#!/usr/bin/env node
// Sample collector for hook payloads (not shipped). Reads stdin and writes it unchanged to
// $TERRARIUM_CAPTURE_DIR/<hook_event_name or "unknown">-<n>.json. Prints nothing, exits 0.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

try {
  const dir = process.env.TERRARIUM_CAPTURE_DIR
  if (dir) {
    const raw = readFileSync(0)
    let name = 'unknown'
    try {
      const j = JSON.parse(raw.toString('utf8'))
      const ev = j && (j.hook_event_name || j.hookEventName)
      if (typeof ev === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(ev)) name = ev
    } catch {}
    mkdirSync(dir, { recursive: true })
    let n = 1
    while (existsSync(join(dir, `${name}-${n}.json`))) n++
    writeFileSync(join(dir, `${name}-${n}.json`), raw)
  }
} catch {}
process.exit(0)
