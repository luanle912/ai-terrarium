# Codex rollout fixtures

Written by hand with fake values, from the line structure of the owner's real rollout files (Codex CLI 0.135.0,
`session_meta.payload.cli_version`, originator `codex-tui`, `source: "cli"`). Every string, id, path and timestamp is
invented; only line `type`, `payload.type` and key names follow the real files.

- `...0001.jsonl`: one turn with tool calls (shell, patch, an MCP tool, stdin) ending in `task_complete`.
- `...0002.jsonl`: a turn cut short by the user. The real files have `turn_aborted` (reason `interrupted`) but no
  tool call right before it; the call before the abort here is synthesised from the structure.

Line kinds seen in the real files (`type` / `payload.type`), and what we make of them:

| Line | Used as |
|---|---|
| `session_meta` | start (carries `cwd`; the session id is in the file name) |
| `turn_context` | start (repeats `cwd` every turn, so the project survives a missed `session_meta`) |
| `event_msg/task_started` | not used |
| `event_msg/user_message` | prompt |
| `response_item/function_call` (`name`, optional `namespace` `mcp__*`), `response_item/custom_tool_call` | tool_start |
| `response_item/function_call_output`, `custom_tool_call_output`, `event_msg/mcp_tool_call_end` | tool_end |
| `event_msg/task_complete`, `event_msg/turn_aborted` | idle (end of turn) |
| `event_msg/agent_message`, `response_item/message`, `reasoning`, `token_count`, `patch_apply_end`, `web_search_end`, `response_item/web_search_call`, `compacted`, `context_compacted` | ignored |

Tool names seen: `exec_command`, `apply_patch`, `write_stdin`, `js`, `js_add_node_module_dir`, `view_image`. No sub-agent
sessions were seen (every `source` was `cli`), so there are no sub_start/sub_end events from rollouts.
