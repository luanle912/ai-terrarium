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
