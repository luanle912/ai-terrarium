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
  // Gemini CLI, from its docs. Its Notification is only sent for tool permission (see NOTIFICATIONS).
  gemini: {
    SessionStart: 'start', BeforeAgent: 'prompt', BeforeTool: 'tool_start', AfterTool: 'tool_end',
    AfterAgent: 'idle', SessionEnd: 'end',
  },
}

// Claude Notification: ntype -> [kind, wait]
const NOTIFICATIONS = {
  claude: {
    permission_prompt: ['wait', 'permission'],
    elicitation_dialog: ['wait', 'question'],
    agent_needs_input: ['wait', 'question'],
    idle_prompt: ['idle', undefined],
  },
  gemini: { ToolPermission: ['wait', 'permission'] },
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
  // Gemini CLI built-in tool names, from its docs. MCP tools there are named mcp_<server>_<tool>, so they land in 'Other'.
  gemini: {
    run_shell_command: 'Bash',
    write_file: 'Edit', replace: 'Edit',
    read_file: 'Read', read_many_files: 'Read',
    search_file_content: 'Grep', glob: 'Grep',
    web_fetch: 'WebFetch', google_web_search: 'WebFetch',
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
  if (ev === 'Notification' && Object.prototype.hasOwnProperty.call(NOTIFICATIONS, vendor)) {
    const table = NOTIFICATIONS[vendor]
    const n = Object.prototype.hasOwnProperty.call(table, line.ntype) ? table[line.ntype] : null
    if (!n) return null
    ;[kind, wait] = n
  } else {
    kind = Object.prototype.hasOwnProperty.call(EVENTS[vendor], ev) ? EVENTS[vendor][ev] : undefined
    if (!kind) return null
    if (kind === 'wait') wait = ev === 'question.asked' ? 'question' : 'permission'
  }
  if (vendor === 'opencode' && line.aid) {
    // An OpenCode task child is never deleted when it finishes; its idle is the only end signal, so it ends the
    // sub-agent row. If it runs again, its next prompt (or any event after the table's tombstone) brings it back.
    if (kind === 'start') kind = 'sub_start'
    else if (kind === 'end' || kind === 'idle') kind = 'sub_end'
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

module.exports = { translate, standardTool, TOOL_NAMES, EVENTS }
