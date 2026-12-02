# Hook fixtures

## Config file shapes (checked 2026-12-02)

Claude Code `~/.claude/settings.json` and Codex `~/.codex/hooks.json` use the same nesting, which is what
`lib/hooks/vendors.js` writes:

```json
{ "hooks": { "PreToolUse": [ { "matcher": "*", "hooks": [
  { "type": "command", "command": "\"/abs/node\" \"/abs/bin/terrarium-hook.js\" claude", "async": true } ] } ] } }
```

- Claude Code (https://code.claude.com/docs/en/hooks): every event we use exists (`PostToolUseFailure`,
  `PermissionRequest`, `SubagentStart`, `StopFailure` included). `async: true` on a command hook runs it in the
  background. `matcher` `"*"`, `""` or omitted all match everything; `Stop` and `UserPromptSubmit` ignore a matcher.
- Codex (https://developers.openai.com/codex/hooks, which now redirects to https://learn.chatgpt.com/docs/hooks):
  user file `$CODEX_HOME/hooks.json`, default `~/.codex/hooks.json`; an optional top-level `"description"` is
  allowed. Events: `SessionStart, SessionEnd, SubagentStart, SubagentStop, PreToolUse, PostToolUse,
  PermissionRequest, PreModelRequest, PostModelRequest, PreCompact, PostCompact, UserPromptSubmit, Stop, Interrupt`
  (no `Notification`). `matcher` is a regex; `"*"`, `""` or omitted match all. `async` is a boolean for command
  hooks; `SessionEnd` always runs synchronously. `Interrupt` may run in the background too (1 s default timeout,
  3 s max), but we keep it synchronous as planned. Non-managed hooks must be trusted in `/hooks` before they run,
  and trust is tied to the hook's hash, so a changed command (new node path) needs approving again.

## Payload fixtures

One file per event, named `<hook_event_name>.json`: exactly what the agent writes to the hook's stdin, with long
strings, real paths and ids replaced by fake values of the same type (key names and structure unchanged).

| Agent | Version | Date | How |
|---|---|---|---|
| Claude Code | 2.1.333 | 2026-12-02 | captured from a real session with `tools/hook-capture.mjs` |
| Codex | 0.139.0 | 2026-12-02 | built from docs 2026-12-02, not captured. Re-capture with `tools/hook-capture.mjs` once Codex is signed in |
| Gemini CLI | 0.40.1 | 2026-12-02 | built from geminicli.com docs 2026-12-02, not captured (see below) |

### Real key names

| Meaning | Claude Code | Codex |
|---|---|---|
| event name | `hook_event_name` | `hook_event_name` |
| session id | `session_id` | `session_id` |
| subagent id | `agent_id` | `agent_id` |
| agent type | `agent_type` | `agent_type` |
| tool name | `tool_name` | `tool_name` |
| notification type | `notification_type` | none (no Notification event) |
| directory | `cwd` | `cwd` |

### Facts later tasks need

- Claude `Notification` has `notification_type` (seen: `"permission_prompt"`) and `message`.
- Claude subagent tool events (PreToolUse and friends run by a subagent) carry `agent_id` and `agent_type`;
  `SubagentStart` and `SubagentStop` carry them too.
- Claude's tool name for starting a subagent is `"Agent"`, not `"Task"`.
- Claude payloads also carry `prompt_id`, `scratchpad_dir`, `effort` (an object, `{ "level": ... }`) and
  `permission_mode` (not on every event).
- Codex subagent hooks use the PARENT `session_id`; the subagent is told apart by `agent_id`.
- Codex has no `Notification` event. `PermissionRequest` has no `tool_use_id`. `SessionEnd` has only `reason`.
- Codex fixtures use only the keys the docs list; values are plausible fakes.

### Codex tool names are unverified

The Codex fixtures use `"Bash"` and `"apply_patch"` in `tool_name` because the docs say so; no real Codex capture
exists yet. `lib/hooks/translate.js` therefore accepts `Bash` plus the planned names (`shell`, `local_shell`,
`exec_command`, `apply_patch`, `read_file`, `view_image`, `web_search`). Recheck the table against a real capture
once Codex is signed in.

## OpenCode (plugin, not a command hook)

OpenCode has no hook config. It auto-loads `.js`/`.ts` files from `~/.config/opencode/plugins/`
(https://opencode.ai/docs/plugins/; the docs' plugin-API page was a 404 on 2026-12-02), so `lib/hooks/vendors.js`
installs one file (`kind: 'file'`): a copy of `hook/opencode-plugin.js`, marked by its first line
`// terrarium-opencode-plugin v1`. Uninstall deletes it only while that mark is there.

Version: OpenCode 1.19.6, read from the npm type definitions (`@opencode-ai/plugin` and `@opencode-ai/sdk` 1.19.6).
Fixtures in `opencode/` are **built from those types, not captured** (OpenCode is not installed here); each is the
object the plugin receives: the `event` argument for session/permission/question events, the first argument for
the `chat.message` and `tool.execute.*` hooks. Re-capture once OpenCode is installed.

- API: V1. `Plugin = (input) => Promise<Hooks>` with `event: ({ event })`, `"chat.message"`,
  `"tool.execute.before"` and `"tool.execute.after"`. (`@opencode-ai/plugin/v2/*` is a separate Effect-based API we
  do not use.) Plugins are ES modules (package `"type": "module"`), so the file is ESM, imports only `node:` core
  and exports one named function (`TerrariumPlugin`), because the loader calls every exported function.
- Events we use: `session.created` (`properties.info` is a Session; a child has `info.parentID`),
  `session.deleted` (`properties.info`), `session.idle` and `session.error` (`properties.sessionID`; `sessionID` is
  optional on error). Permission: `permission.updated` in the v1 SDK types, `permission.asked` in v2 types; the
  plugin handles both. v2 also has `question.asked`. Tool hook input: `{ tool, sessionID, callID }` (after: plus
  `args`). Hook input has no cwd; the plugin uses `input.directory` from the plugin context, or `info.directory`.
- Not used: the `permission.ask` hook, because its `output.status` could change behaviour; we never write to `output`.
- Tool names: the types do not list built-in tool names. `translate.js` assumes `bash, edit, write, multiedit, patch,
  apply_patch, read, grep, glob, list, webfetch, websearch, codesearch, task` from OpenCode's own tool list; unverified.

## Gemini CLI and Antigravity

Gemini CLI 0.40.1 cannot run on the capture machine: `gemini -p` fails with `IneligibleTierError` ("no longer
supported for Gemini Code Assist for individuals ... migrate to Antigravity"). Gemini's docs say the CLI was replaced
by Antigravity CLI for unpaid and Google One users on 2026-06-18 (Google's blog says Pro and Ultra subscribers too;
enterprise and Code Assist Standard keep Gemini CLI). Antigravity CLI is not installed here; Google's blog says it
keeps "Hooks" but without 1:1 parity and gives no config path. **Ruling: only the Gemini CLI hook format is supported**
(`VENDORS.gemini`, `~/.gemini/settings.json`). **Antigravity CLI hooks are unverified**; we never read Antigravity's
files.

Fixtures in `gemini/` are **built from https://geminicli.com/docs/hooks/ and /docs/hooks/reference/, not captured**.
Common keys: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp` (ISO 8601). Per event:
`BeforeTool` `tool_name`, `tool_input`; `AfterTool` adds `tool_response {llmContent, returnDisplay}`; `BeforeAgent`
`prompt`; `AfterAgent` `prompt`, `prompt_response`, `stop_hook_active`; `SessionStart` `source`; `SessionEnd`
`reason`; `Notification` `notification_type` (`"ToolPermission"`), `message`, `details`.

- Config: `{"hooks": {"BeforeTool": [{"matcher": "*", "hooks": [{"name": "terrarium", "type": "command",
  "command": "...", "timeout": 5000}]}]}}`. `timeout` is in milliseconds, there is no `async` field, and a lifecycle
  matcher is an exact string (`"*"` or `""` match all). Project-level hooks are fingerprinted, so a changed command
  needs trusting again; we only write the user file.
- On exit 0, Gemini parses stdout as JSON, so the hook prints exactly `{}`.
- Tool names (`run_shell_command`, `write_file`, `replace`, `read_file`, `read_many_files`, `search_file_content`,
  `glob`, `web_fetch`, `google_web_search`) come from the docs and are unverified. Re-capture once a working Gemini CLI
  is available.

## Codex rollout files

Line types of `~/.codex/sessions/**/rollout-*.jsonl` (Codex 0.135.0) are listed in
`tests/fixtures/transcripts/codex/README.md`. They tell tool start, tool end and end of turn apart, so
`lib/codex-rollout.js` can show Codex agents before hooks are approved.
- Lifecycle rule: an OpenCode task child session is not deleted when it finishes, so for a line with `aid` set
  (child session) `session.idle` translates to `sub_end`; a top-level `session.idle` stays `idle`. A child that
  runs again comes back through its next `chat.message` (prompt) or, once the table's 30 s tombstone has passed,
  any other event. Nested children are attached to the top-most ancestor (sid = root, aid = the nested child).
