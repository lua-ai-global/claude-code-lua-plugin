---
description: Wire third-party SaaS through Unified.to — browse the catalog, inspect a connector, list connections and their owners, turn connections on or off for the agent and set what it can do with them, manage their auto-provisioned MCP servers and event subscriptions (webhooks/triggers), disconnect or convert. Wraps `lua integrations <action>`; the browser-based connect/update flows are printed for the user's own terminal.
---

You are `/lua-integrations`. The user typed `/lua-integrations $ARGUMENTS` (`<verb> [args]`). Facts: `${CLAUDE_PLUGIN_ROOT}/lib/knowledge/integrations.md` (command shapes, owners and access, the "integration MCP before custom tools" rule, the `<object>.<created|updated|deleted>` event grammar). lua-cli 3.33.0 actions (`src/cli/command-definitions.ts` ~1166, `src/utils/aliases.ts`, `src/commands/integrations.ts`): `available`, `list`, `info`, `connect`, `update`, `disconnect`, `convert`, `webhooks <list|events|create|delete|pause|resume>` (`triggers` is an alias of `webhooks` — always emit `webhooks`; the permission rules are written for that spelling) and `mcp <list|activate|deactivate>`. ⏳ lua-cli 3.78.0 adds `attach`, `detach`, `access` and `--scope workspace`: before using them run `Bash(lua --version)`; below 3.78.0 say they need lua-cli 3.78.0, offer `/lua-update`, and stop. Anything else: print that list and stop. Do not confuse this with `lua triggers` (platform paste-anywhere triggers) or `lua mcp` (`LuaMCPServer` primitives).

Words: **User connection**, **Agent connection**, **Workspace connection**, **Read only**, **Read and change**. Never "personal".

## Build session (`LUA_BUILD_SESSION=1`)

In a live build session (`${CLAUDE_PLUGIN_ROOT}/lib/knowledge/build-session.md` §3) skip Step 0. Step 1's read-only verbs run as written. `access` without change flags is a read too. Every other verb is a request the user approves in Lua Desktop: `mcp__lua-session__request_action {agentId, command: "integrations <verb>", args: [<the flags Step 2 or Step 3 would pass>], reason}` (for example `command: "integrations connect"`, `args: ["--integration", "hubspot", "--auth-method", "oauth", "--scopes", "all"]`). `connect` and `disconnect` with `--scope workspace` are not available in a session: the user's workspace admin does that on the Tools page in Workspace. For `connect` and `update`, Desktop shows the user the authorisation link and they finish it in their browser: never print a command for their own terminal. An API key or token is named with `mcp__lua-session__request_secret`, never asked for in chat. Say in one line what is waiting in Lua Desktop and end your reply; the outcome arrives as a `<lua-action-result>` note. Never re-run the command or try another route. When it arrives, run `mcp list` and `webhooks list` to confirm.

## Step 0 — auth preflight (auto-resolve via Skill tool)

Run `Bash(lua models list --json --ci)` — a 1–2 s authenticated call (no project needed). Exit 0 or 10 = authenticated (10 = a typed key scoped away from the model catalog; fine). Exit 9 = not authenticated: use the **Skill tool** with `skill: "lua-auth"`, then re-probe; if still 9, abort with the CLI error verbatim. Exit 11 = the Lua API is unreachable: abort with that line (do not start a login). Do not use `lua agents` as the probe — it walks every organisation and can take 20 s or more on large accounts.

## Step 1 — read-only verbs run immediately, no prompt

Each matches an `allow` rule — keep the flag order exactly as written (`--ci` right after the verb):

- `available` → `Bash(lua integrations available --ci)` — the catalog grouped by category (text; `--json` is accepted but ignored here)
- `list [agent|user|all|workspace]` → `Bash(lua integrations list --ci [--scope agent|user|all|workspace] --json)`: connections with id, type, owner and MCP state; ⏳ 3.78.0 rows add `access` and `toolsOffCount`, and `--scope workspace` (or `all`) adds the connections this agent can turn on with `attach`
- `info <type>` → `Bash(lua integrations info <type> --ci --json)` — auth methods, OAuth scopes, token fields, supported events; run it before composing any `connect`
- `webhooks list` → `Bash(lua integrations webhooks list --ci --json)`
- `webhooks events <type>` → `Bash(lua integrations webhooks events --ci --integration <type> --json)` (or `--connection <id>` for a connected account); each row carries `objectType`, `event` and `webhookType` (`virtual` = polling)
- `mcp list` → `Bash(lua integrations mcp list --ci)` — every connection with its auto-provisioned MCP server and Active/Inactive state

## Step 2 — mutating verbs: the Bash permission prompt IS the single confirmation (§3.7)

`lua integrations connect|update|disconnect|convert|attach|detach|access`, `lua integrations webhooks create|pause|resume`, `lua integrations mcp activate|deactivate` and `lua * delete*` are in the `ask` tier of the plugin's permission template (`/lua-doctor` installs it), so Claude Code shows the exact command and waits for the user. Do **not** add an AskUserQuestion on top. If a required id is missing from `$ARGUMENTS`, run the matching read-only verb first and take the id from its output — do not ask. State in one line what the command targets, then run it:

- `disconnect <connectionId>` → `Bash(lua integrations disconnect --ci --connection-id <id> [--scope user [--forget]])` (no CLI prompt; a User connection keeps what it added to memory unless `--forget`). ⏳ `--scope workspace` removes a Workspace connection from every agent and needs a workspace admin
- `convert <connectionId>` → `Bash(lua integrations convert --ci --connection-id <id> --force)` — makes this Agent connection the user's own User connection; `--force` replaces the CLI's own y/N, which would throw under `--ci`
- ⏳ `attach <connectionId>` / `detach <connectionId>` → `Bash(lua integrations attach|detach --ci --connection-id <id>)`: turn a connection on or off for this agent; `detach` keeps the account connected
- ⏳ `access <connectionId> [read|full] [off a,b] [on c]` → `Bash(lua integrations access --ci --connection-id <id> [--access read|full] [--tool-off a,b] [--tool-on c] --json)`. Without change flags it prints what the agent can do (it still asks: the rule cannot tell a read from a change). `read` = Read only, `full` = Read and change. A custom MCP server has no Read only: switch off tools instead. Explain a refusal with the code table in integrations.md
- `webhooks create <connectionId> <object> <created|updated|deleted> [url]` → `Bash(lua integrations webhooks create --ci --connection <id> --object <object> --event <event> --hook-url <url> [--interval <min>])` — **always pass `--hook-url`**: there is no default, and without it the CLI prompts "Where should events be sent?" (exit 1 under `--ci`). To wake the agent use `https://api.heylua.ai/webhook/unifiedto/data` (the CLI's own "Wake up my Lua agent" value, `<LUA_API_URL>/webhook/unifiedto/data`), unless the user names a custom endpoint. `--interval 60|120|240|480|720|1440|2880` is required when `webhooks events` marks the event `virtual`. An unsupported pair is exit 2 `Event '<o>.<e>' is not supported`
- `webhooks pause|resume <webhookId>` → `Bash(lua integrations webhooks pause|resume --ci --webhook-id <id> [--reason '<t>'])`; `webhooks pause|resume connection <connectionId>` → `… --connection-id <id>` (every trigger of that connection)
- `webhooks delete <webhookId>` → `Bash(lua integrations webhooks delete --ci --webhook-id <id>)` (no CLI prompt)
- `mcp activate|deactivate <connectionId>` → `Bash(lua integrations mcp activate|deactivate --ci --connection <id>)` — toggles the connection's MCP for the agent (an integration MCP, not a `LuaMCPServer`; the production-gated `lua mcp activate` is a different command)

## Step 3 — `connect` and `update` are browser flows: give the user the command for their own terminal

`connect` always opens the Unified.to authorisation page in a browser and waits up to 5 minutes on a local callback server — with `--auth-method token` too (the token fields are typed on that page), so there is no headless path even with every flag pinned (`connectIntegrationFlow` in integrations.ts); `update` re-opens the browser to re-authorise. Never run either from Bash. Compose the exact command from `info <type>` (auth methods, scope names) and print it:

```
lua integrations connect --integration <type> --auth-method oauth|token --scopes all|<a,b> --scope agent|user [--account-label '<l>'] [--hide-sensitive true|false] [--triggers ev1,ev2]
lua integrations update --connection-id <id> [--scopes all] [--scope user]
```

Always print `--scope`. `agent` = Agent connection (this agent, for everyone who can use it); `user` = User connection (only the user's own private agents, only when they use them; publishing the agent removes it); ⏳ `workspace` = Workspace connection (a workspace admin, then `attach` per agent). Triggers, account labels and `--hide-sensitive` are Agent-connection only and rejected with `--scope user`; an agent `connect` under `--ci` needs `--account-label`. ⏳ From lua-cli 3.44.0 `--hide-sensitive` defaults to **false** (it was true): include `--hide-sensitive true` in the printed line unless the user chose otherwise. When the user reports back, run `mcp list` and `webhooks list` to confirm the MCP is Active and the subscriptions exist, then activate/subscribe with Step 2 if not. Tell the user to ignore the CLI's post-connect hint `lua triggers create --connection <id>` — that command is a tombstone that prints a redirect notice and creates nothing; subscribe with `webhooks create` instead.

## Step 4 — present

Summarise: connection ids, types and owners, MCP Active/Inactive, ⏳ access (Read only / Read and change, tools off), trigger ids with `<object>.<event>` and paused/active state. Repeat the rule from integrations.md when the user is about to write code: the connection's MCP already exposes CRUD — custom tools only for derived logic, `Integrations.passthrough` for raw endpoints, one subscription per event the agent actually reacts to (each fires a paid turn). Exit codes: `1` API refusal (print the `✖` line), `2` usage (a required `--connection-id` / `--webhook-id` / event, an invalid flag value, or a verb this CLI version lacks), `3` not found, `9` auth (→ `/lua-auth`), `10` forbidden, `11` unreachable. `--json` is honoured by `list`, `info`, `webhooks list`, `webhooks events` and ⏳ `access` — summarise it, never dump it raw unless asked.
