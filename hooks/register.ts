import type { Register } from 'claude-code'
import { homedir } from 'node:os'

// `terrarium connect` installs a LaunchAgent that keeps the server running (lib/launchd.js): with its plist present the
// plugin leaves the server to it and spawns nothing (one server per machine).
const LAUNCH_AGENT = 'Library/LaunchAgents/click.openlabs.terrarium.plist'

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)

    const serverPath = `${$.plugin.root}/server.js`
    const exists = await $.fs.exists(serverPath)
    if (!exists) {
      $.ui.toast(`claude-office: server.js not found at ${serverPath}`)
      return started
    }
    if (await $.fs.exists(`${homedir()}/${LAUNCH_AGENT}`)) {
      $.ui.log('claude-office: the terrarium LaunchAgent runs the server', { to: 'debug' })
      return started
    }

    void (async () => {
      try {
        const server = $.process.spawn({
          argv: ['node', serverPath],
          env: { PORT: '4317' },
        })
        $.ui.toast(`Claude Office server started on :4317\nrun \`node ${serverPath} open\` to view`)
        $.ui.status('Office :4317')
        for await (const { stream, text } of server) {
          if (stream === 'stderr' && text.trim()) {
            $.ui.log(`claude-office: ${text.trim()}`, { to: 'debug' })
          } else if (stream === 'stdout') {
            // The publisher's log lines (tokens are already masked by the server).
            for (const line of text.split('\n')) {
              if (line.startsWith('terrarium:')) $.ui.log(`claude-office: ${line.trim()}`, { to: 'debug' })
            }
          }
        }
        $.ui.status(undefined)
      } catch (err) {
        $.ui.log(`claude-office: server failed to start`, { to: 'debug' })
        $.ui.status(undefined)
      }
    })()

    return started
  })
}
