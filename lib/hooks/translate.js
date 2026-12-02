'use strict'
// Turns one validated IPC line (see lib/hooks/ipc.js) into a HookEvent, the one shape the rest of the app
// reads, whichever agent sent it. Returns null for lines we do not use. The raw tool name never leaves here:
// only a standard name does, so kindOf() (lib/public-view.js) can group it.

const TOOL_NAMES = new Set(['Bash', 'Edit', 'Read', 'Grep', 'WebFetch', 'Task', 'Other', 'mcp__hook'])

// event name -> kind. 'Notification' is not here: it depends on ntype (see NOTIFICATIONS).
const EVENTS = {
  claude: {
    SessionStart: 'start', UserPromptSubmit: 'prompt', PreToolUse: 'tool_start',
    PostToolUse: 'tool_end', PostToolUseFailure: 'tool_end',
    PermissionRequest: 'wait', Stop: 'idle', StopFailure: 'error',
    SubagentStart: 'sub_start', SubagentStop: 'sub_end', SessionEnd: 'end',
  },
  codex: {
    SessionStart: 'start', UserPromptSubmit: 'prompt', PreToolUse: 'tool_start', PostToolUse: 'tool_end',
    PermissionRequest: 'wait', Stop: 'idle', Interrupt: 'idle',
    SubagentStart: 'sub_start', SubagentStop: 'sub_end', SessionEnd: 'end',
  },
  // From the passive plugin (hook/opencode-plugin.js). A child session arrives with aid set, so start/end of it
  // become sub_start/sub_end below.
  opencode: {
    'session.created': 'start', 'chat.message': 'prompt', 'tool.execute.before': 'tool_start',
    'tool.execute.after': 'tool_end', 'permission.asked': 'wait', 'question.asked': 'wait',
    'session.idle': 'idle', 'session.error': 'error', 'session.deleted': 'end',
  },
}

// Claude Notification: ntype -> [kind, wait]
const NOTIFICATIONS = {
  permission_prompt: ['wait', 'permission'],
  elicitation_dialog: ['wait', 'question'],
  agent_needs_input: ['wait', 'question'],
  idle_prompt: ['idle', undefined],
}

const TOOL_GROUPS = {
  claude: {
    Bash: 'Bash',
    Edit: 'Edit', Write: 'Edit', MultiEdit: 'Edit', NotebookEdit: 'Edit',
    Read: 'Read',
    Grep: 'Grep', Glob: 'Grep',
    WebFetch: 'WebFetch', WebSearch: 'WebFetch',
    Task: 'Task', Agent: 'Task',
  },
  // Codex names are from its docs, not yet seen in a real capture. 'Bash' is what the docs show for the shell tool.
  codex: {
    Bash: 'Bash', shell: 'Bash', local_shell: 'Bash', exec_command: 'Bash',
    apply_patch: 'Edit',
    read_file: 'Read', view_image: 'Read',
    web_search: 'WebFetch',
  },
  // OpenCode built-in tool names, lower case; from memory of its tool list, not from a capture (the plugin types do
  // not list them). MCP tools there are named <server>_<tool>, so they cannot be told apart and land in 'Other'.
  opencode: {
    bash: 'Bash',
    edit: 'Edit', write: 'Edit', multiedit: 'Edit', patch: 'Edit', apply_patch: 'Edit',
    read: 'Read',
    grep: 'Grep', glob: 'Grep', list: 'Grep',
    webfetch: 'WebFetch', websearch: 'WebFetch', codesearch: 'WebFetch',
    task: 'Task',
  },
}

function standardTool(vendor, tool) {
  if (typeof tool !== 'string' || !tool) return undefined
  if (tool.startsWith('mcp__')) return 'mcp__hook'
  const group = TOOL_GROUPS[vendor]
  return group && Object.prototype.hasOwnProperty.call(group, tool) ? group[tool] : 'Other'
}

function translate(line) {
  if (!line || typeof line !== 'object') return null
  const { vendor, ev } = line
  if (!Object.prototype.hasOwnProperty.call(EVENTS, vendor) || typeof ev !== 'string') return null
  let kind
  let wait
  if (vendor === 'claude' && ev === 'Notification') {
    const n = Object.prototype.hasOwnProperty.call(NOTIFICATIONS, line.ntype) ? NOTIFICATIONS[line.ntype] : null
    if (!n) return null
    ;[kind, wait] = n
  } else {
    kind = Object.prototype.hasOwnProperty.call(EVENTS[vendor], ev) ? EVENTS[vendor][ev] : undefined
    if (!kind) return null
    if (kind === 'wait') wait = ev === 'question.asked' ? 'question' : 'permission'
  }
  if (vendor === 'opencode' && line.aid) {
    if (kind === 'start') kind = 'sub_start'
    else if (kind === 'end') kind = 'sub_end'
  }
  // Claude runs internal helper agents with no agent type; they are not sub-agents to show
  if (vendor === 'claude' && (kind === 'sub_start' || kind === 'sub_end') && !line.atype) return null

  const out = {
    vendor, sid: line.sid, aid: line.aid || null, parent: line.aid ? line.sid : null,
    cwd: line.cwd || null, ts: line.ts, kind,
  }
  if (wait) out.waitReason = wait
  const tool = standardTool(vendor, line.tool)
  if (tool) out.tool = tool
  return out
}

module.exports = { translate, TOOL_NAMES, EVENTS }
