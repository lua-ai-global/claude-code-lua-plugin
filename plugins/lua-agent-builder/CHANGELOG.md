# Changelog

All notable changes to the `lua-agent-builder` plugin. Versions follow the tag `release-prod.yml` cuts from `package.json` (`v<version>`). lua-cli is a TypeScript SDK/CLI; it is unrelated to the Lua programming language.

## 1.21.1

### Added

- **`shared-count-untested`, a warn-only release note for pages that count a shared collection** (`lib/shared-read-check.mjs`, `hooks/record-preview-call.mjs`, `hooks/check-webapp-release.mjs`, `lib/knowledge/build-session.md` §5 and the hooks table). Since 1.20.16 the builder is told to show numbers with `Data.count` / `Data.countBy`, and `shared-untested` skipped those reads, so a dashboard tile counting a shared collection no test chat wrote to went out showing 0 with no note. Before `request_release`, each web-app GET route (and each helper) that calls `count` or `countBy` on a `Data.shared` collection is now named until a `preview_webapp {route}` call of that route answered 2xx JSON with a `count` above 0, non-empty `buckets` or a plain number above 0 for that collection: as the whole answer (`{ count: 3 }`), or under a key that names the collection (`{ leads: { count: 3 } }`, `{ leads: 3 }`), at most three levels down. A bare countBy bucket list (`[{ value, count }]`, every item exactly those two fields) with a count above 0 also proves, as the whole answer or under a key naming the collection. A `count` field on a record in a list is not a count answer. A count of 0, empty buckets or buckets that all count 0 prove nothing: that is the tile no test filled. A positive count under a generic key (`{ data: { count: 3 } }`) names no collection and proves nothing. A preview of the same route that showed records of the collection also clears its count (records shown mean it is not empty). The note says the tile will show 0 until a test chat writes a row and a preview shows a count above 0, and that a collection that is empty by design can still be released (said under "Not tested yet"). Like every check there, it never blocks.
- The preview record keeps count proofs (`{ app, route, keys, at }`, the keys a positive count sat under) in their own `provedCounts` list next to `proved`, so a count proof never clears a record read, and 1.21.0 reading a newer file never takes a count proof for a record proof. A record file written by 1.21.0 still loads. A count under a key that does not name the collection (`{ total: 3 }`, `{ newLeads: 3 }`) is not recognised and keeps the note: put it under the collection name, or say why under "Not tested yet". On a route with two count tiles, each one needs its own count above 0. A helper count is matched to no route, so one that only a POST path uses warns on every release: list it as empty by design or not a tile.

## 1.21.0

### New

- **Connection owners and what an agent can do with a connection** (`lib/knowledge/integrations.md` new § Owners and access, `commands/lua-integrations.md`, `cli-reference.md`, `decision-trees.md`, `primitives.md` `Integrations.passthrough`, `build-session.md` §3). The builder now uses three owners everywhere: User connection, Agent connection and Workspace connection, with the table of which agents each one reaches. It knows the ⏳ lua-cli 3.78.0 commands `lua integrations attach`, `detach`, `access` and `--scope workspace`, checks `lua --version` before using them, and offers `/lua-update` below 3.78.0. Per agent, a connection is Read only or Read and change, and single tools can be switched off: `list_*` and `get_*` tools read, every other tool changes data, and custom MCP servers get tool switches but no Read only. A switched-off tool or Read only also limits raw vendor calls (`passthrough_read_only`, `connection_tool_off`). The CLI's refusal codes are listed with what to tell the user. The decision tree sends "the agent should only read" or "never use this tool" to `access` instead of a wrapper tool.
- **Permission rules** (`lib/permissions-template.json`): `lua integrations attach`, `detach` and `access` are `ask` rules. `access` asks even without change flags, because an allow glob for the read would also admit `--access full`. In a build session `attach`, `detach` and a changing `access` are approval cards, and `access` without change flags is a read (`lib/session-commands.mjs`, same as the server table).
- `scripts/lint-knowledge-commands.mjs` knows `attach`, `detach` and `access` as `lua integrations` actions.

### Fixed

- **`lua integrations list --json` works** (`integrations.md`, `/lua-integrations`). The knowledge said `list` ignores `--json` and prints text; lua-cli 3.77.0 prints JSON for every scope (`--scope all --json` is `{ agent, user }`). Only `available` and `mcp list` print text whatever you pass. `/lua-integrations list` now reads JSON.
- **`--ci` never prompts for the owner**: no `--scope` means `agent`, an agent `connect` needs `--account-label`, and `disconnect --scope user` keeps memories unless `--forget` is passed.
- "Personal connection" and "re-home" are replaced by User connection and Agent connection; `convert` is described as making an Agent connection the user's own User connection.

## 1.20.16

### Fixed

- **Web-app routes read lists with `Data.query` and numbers with `Data.count` / `Data.countBy`, not a `Data.get` page walk** (`lib/knowledge/web-apps.md` §3, `primitives.md` `Data` and `Data.shared`). The route example read `Data.get(...).data` and the Data API list had no `query`, `count` or `countBy`, so built dashboards paged through whole collections on every view, and a route that walks a growing collection ends in `WALL_TIMEOUT`. The example now uses `Data.query` with `fields`, §3 says when to use `query`, `count`, `countBy` or a summary row kept with `Data.increment` (lua-cli 3.75.0+), and the `Data.shared` reader list includes `query`, `count` and `countBy`.
- **`shared-untested` sees a route that reads a shared collection with `query`** (`lib/shared-read-check.mjs`). It knew only `get`, `getEntry` and `search`, so a page moved to `Data.shared(name).query` would have lost the warning. `count` and `countBy` stay unlisted: they answer numbers, which no preview record can prove.

## 1.20.15 (LUA-2372)

### Fixed

- **A fleet lua command whose folder is not in doubt runs pinned instead of being refused** (`lib/session-mode.mjs`, `hooks/session-guard.mjs`, `lib/hook-runtime.mjs`). When the shell is inside a real agent folder and the command names no other (a bare `lua compile --ci`, or a relative `cd` that leads to an agent folder), the session guard now runs the same command behind `cd <the shell's directory> &&` (the documented PreToolUse `updatedInput` rewrite) and tells the builder it did. That is exactly the command the `FLEET_FOLDER_UNPINNED` refusal named, so nothing runs that the refusal would not have led to, and a parallel call can no longer move the shell in between. Prod 30 Nov to 3 Dec, after 1.20.13: about 90 refusals across 15 of 18 team builds; 37 of 50 distinct refusals were this case, 4 more a relative `cd`, and builders mostly re-sent the bare command two or three times before adding the `cd`. Still refused: a command from the fleet root (no agent to pick), a chain that mixes a bare lua command with a pinned one, `--all-agents` from inside an agent folder, and a folder under the fleet that is not an agent. The session runs in `bypassPermissions`, so the hook's `allow` grants nothing extra; confirm-deploy's deny still wins.

## 1.20.14 (LUA-2497)

### Fixed

- **Hand-offs between agents, and the pages that read them, are tested before the release** (`lib/knowledge/build-session.md` §1, §5, §6; `primitives.md` `Data.shared`; `agents/lua-debug.md`; `web-apps.md`). The builder was told a test chat cannot write a shared collection, so a hand-off and any page reading it were left for "one dry-run record after the release". That stopped being true on 18 Nov 2026: every test chat of a build session, and every `preview_webapp {route}` call, reads and writes one session copy of the shared collections. A prod estate-agency app went live with a Leads page reading `leads` that nothing wrote, and the owner found "No leads yet" himself. The rule is now: send the test chat that should write the record, run the receiving agent's test chat when it reads from a chat, then call `preview_webapp {route}` on the page's route and check the record and its fields. A page that reads a shared collection no test wrote to is listed under **Not tested yet** in plain words ("The Leads page hasn't been checked: no test chat has written a lead yet."). `lua test` still rejects every `Data.shared` call; outside a build session a hand-off is still checked between the deployed agents.

### Added

- **`shared-untested`, a warn-only release check** (`lib/shared-read-check.mjs`, `hooks/record-preview-call.mjs`, `hooks/check-webapp-release.mjs`). A new PostToolUse hook on `preview_webapp` remembers, per build session, each route call that answered 2xx with a record that is not a sample, and the answer keys it sat under (in `~/.cache/lua-agent-builder/shared-reads-<session>.json`, outside the agent folders). The session copy holds only what this session's tests wrote, so a record there came from a test. A record counts for a collection only under a key that names it (`leads`, `lead`), a generic list key (`items`, `data`, …) or as the whole answer: `{ leads: [], user: { id } }` proves nothing about leads. Before `request_release`, each web-app GET route that reads a `Data.shared` collection, and each helper read (proved by any GET route of the app), that no recorded call showed a record of is named, with what to test and the plain words for the summary. A failure in this check never drops the release's other notes. Like every check there, it never blocks.

## 1.20.13 (LUA-2372)

### Fixed

- **Integration catalog reads are no longer refused in a fleet session** (`lib/session-mode.mjs`). `lua integrations available|catalog|info|inspect` answer the same from every agent folder (the org's catalog), so they now run from whichever agent folder the shell is in. Prod 20-27 Nov: 872 `FLEET_FOLDER_UNPINNED` refusals across 51 builds, about 1 in 16 of them these reads. From the fleet root they are still refused (lua-cli needs a project folder), and `integrations list` is still pinned: it lists the connections of the agent whose folder it runs in.
- **A relative `cd` is told its absolute folder.** `cd kitchen && lua compile --ci` stays refused (a parallel call can move the shell between the check and the run), but the message now says `Run exactly this: \`cd /workspace/fleet/kitchen && lua compile --ci\`` instead of a `<agent>` placeholder, when the `cd`s lead to a real agent folder.

## 1.20.12 (LUA-2498, one broken page blanked a whole app)

### Added

- **Each page sits in a `PageBoundary`** (`lib/knowledge/web-apps.md` new §4f, `agents/lua-skill-builder.md`). A production app's Viewings page threw while sorting a viewing with no time and no agent; nothing caught it, so the whole app went blank and nobody but the owner found out. Pages are now wrapped in `<PageBoundary resetKey={location.pathname}>` from `@lua-ai-global/ui` (React Router and a hand-rolled switch both shown), `main.tsx` keeps the template's `createRoot` `onUncaughtError` / `onCaughtError` options that call `lua.reportError`, every page is listed in `pages.nav`, and sorts and date formats read missing fields safely.
- **Two warn-only rules in the web-app check** (`lib/webapp-check.mjs`, run by `hooks/check-webapp-release.mjs` before `stage_for_test` / `request_release`): `page-boundary` (the app switches pages through a router, two or more `case '/…'` page cases, or two or more files in `pages/`, and nothing in it is a `PageBoundary` or another error boundary) and `root-error-handlers` (`main.tsx` calls `createRoot(` without `onUncaughtError`). Like every rule there, they never block.
- **The pre-release page check and live crash notes** (`lib/knowledge/build-session.md` §5, §5a, §7; ⏳ platform update of Nov 2026). The pod still has no browser, but the release candidate opens each `pages.nav` path once against the build's test data: a page that throws or renders nothing discards the candidate and the builder gets the path and the error; "Pages not checked" means the check could not run, and the builder says so. A crash in the live app reaches the builder during the release watch as a `<lua-system-note>`: fix it at once.

## 1.20.11 (F36, build-session QA)

### Fixed

- **`FLEET_FOLDER_UNPINNED` says the exact command to run** (`lib/session-mode.mjs`). It showed `cd /workspace/fleet/<agent> && lua compile --ci …`; fleet 08 then retried `lua compile` / `lua apps new` 5-9 times with flags stripped and no `cd` (23 blocks). With the shell inside an agent folder the message is now `Run exactly this: \`cd /workspace/fleet/<that agent> && <the same command>\``; from the fleet root it lists the agent folders; `lua init` is told to make the new folder first. Every suggested command passes the guard (tested).
- **Pinned forms for lua-cli's new flags.** `--dir /workspace/fleet/<agent>` on the command counts as pinned (a CLI without the flag refuses it as an unknown option), and `lua push all --all-agents` is allowed from `/workspace/fleet` itself. `--dir` is a value flag for the session classifier (`lib/session-commands.mjs`, mirrors lua-core-services shared-types `commands.ts`).
- **A blocked push loop explains why and names the allowed form** (`DEPLOY_DENIED_SESSION` for an unresolved command, `lib/knowledge/build-session.md`): a lua command built from shell variables (`lua push $1 $2` in a loop or function) could be a deploy, so it is always refused; write each push out in one chain.

## 1.20.10 — 2026-11-10

### Added

- **A message the user sends while the builder works reaches it at the next tool call** (new PostToolUse hook `hooks/session-midturn.mjs`, `lib/knowledge/build-session.md`). Today such a message waits until the builder's whole turn ends, which can be many minutes.
  - **How:** after every tool call the hook posts the call's `tool_use_id` to the session pod's loopback take route (`LUA_BS_MIDTURN_URL`). The pod answers with the plain-text messages queued behind the turn, already marked delivered, fenced in `<lua-user-message-midturn>`, and the hook adds them as context after the tool result. The pod answers only for a top-level tool call of the running turn, once per call, so each message is delivered exactly once: here, or as the next turn.
  - **Why a hook and not stdin:** probed against the pinned Claude Code 2.1.294. A user message written to stdin mid-turn is folded into the turn only when another tool call follows; written after the last tool call, it opens a second turn the pod never started.
  - **Secret:** each take carries the route's current secret in `x-lua-midturn-secret`. The hook reads it fresh from the 0600 file `LUA_BS_MIDTURN_SECRET_FILE` names, because the secret rotates after every take and is never in the env. The pod refuses a request without it (401), and the pod only answers for a tool call still in flight.
  - **Off by default:** the hook does nothing unless `LUA_BUILD_SESSION`, `LUA_BS_MIDTURN=1`, a loopback `LUA_BS_MIDTURN_URL` and an absolute `LUA_BS_MIDTURN_SECRET_FILE` are all set (lua-core-services sets them only with its own `LUA_BS_MIDTURN=1`). Any error or a 2 s timeout is silent: the message then arrives as the next turn, as before.
  - Messages with files, `interrupt` messages and anything queued behind them keep the old path.

## 1.20.9 — 2026-11-10

### Fixed

- **A one-agent fleet build no longer loses turns to `FLEET_FOLDER_UNPINNED`** (`lib/session-mode.mjs`, `lib/knowledge/build-session.md`).
  - **Evidence** (production fleet session, 10 Nov 2026): the guard blocked 24 bare `lua test skill` / `lua push` / `lua compile` calls. Each block cost Claude a turn. The build looked like the guard refused correct commands "about every second try".
  - **What was really happening:** all 18 calls that started with `cd /workspace/fleet/<agent> &&` ran, and all 24 blocked calls had no `cd` at all. Claude alternated between the two forms. The fleet held one agent folder, and the shell was already inside it every time, so there was no other folder the command could reach.
  - **The fix:** while `/workspace/fleet` holds exactly one agent folder and the shell is inside it, a lua command with no `cd` before it is not blocked. With two or more agent folders the rule is unchanged: each lua command names its own folder, because a `cd` from a parallel call can carry over. The folder list is read when a bare lua command needs it, so an agent added during the session counts at once.

## 1.20.8 — 2026-11-10

### Fixed

Builder-side feedback from production Lua Studio: a power user's 6-agent TypeScript dev fleet, and the founder's own build.

- **Faster builds: test what changed, stage what changed** (`lib/knowledge/build-session.md` new §2a, the session brief). The supervisor and the web app took about 20 minutes, "especially the tests", each step revisited a few times.
  - **Evidence** (production session pods, 10 Nov 2026):
    - first-release builder turns took 9 to 18 minutes;
    - release candidates took 23 to 26 s for one agent, 47 to 71 s for two and 97 s for three;
    - one session failed its candidate three times (60, 122 and 123 s) before the fourth passed, 22 minutes after the first.
  - **Cause** (lua-core `session-tools.service.ts` `stageForTest`, lua-workflow-job `release-candidate.ts`):
    - with no `agentIds`, `stage_for_test` and `request_release` take every editable agent, one after the other;
    - a candidate runs compile, `npm test` and `push all` per agent, then re-runs every distinct Try it message of the session (up to 50), serially.
  - **Now:**
    - the builder passes `agentIds` for changed agents only;
    - it keeps one or two Try it messages per agent and reuses their exact text to re-test;
    - it runs test chats on different agents together;
    - it runs `lua test` only on what changed and keeps `npm test` fast and offline;
    - it passes compile, typecheck and build before the first stage, and installs only after a `package.json` change.
  - **Hook:** `check-webapp-release` adds a speed note when a fleet call names no `agentIds`.
- **Agents first, the app last, the preview early** (build-session.md §5). "Before building all agents in the fleet, it doesn't work."
  - The app is shown early in the preview, with labelled sample data naming the missing agents.
  - The agents are built and tested first, and each page is wired to live records once its agent passes.
  - The first release ships the agents with the app, never the app alone ahead of the agents it needs (web-apps.md §5a).
- **Done means it ran** (build-session.md new §5a). The founder's build stopped after the release with "next run at 13:00".
  - After a release, the builder gets a safe first run of each job (`request_action` `jobs trigger` for a read-only or dry-run job, or waiting for a run due within about 10 minutes).
  - It reads the run from `lua logs`, fixes what fails, and reports done only with the run id, time, result, records saved and what the app's status strip shows.
  - A session has no timer: for a later run it says when and checks on the user's next message (build memory). It never says "press X" without making sure X exists.
  - Platform gap named: a `wake_at` session tool, or a note on a released agent's first job run.
- **Colour: polished, on the design system** (web-apps.md new §4d, `agents/lua-skill-builder.md`). The founder: "very monochrome". In ui 0.3 and 0.4 `--primary` is near-black, and the Workspace default accent (`mono`) keeps it so.
  - Colour comes from `brand`, `chart-1`…`chart-5` and `success` / `info` / `warning`, with `destructive` only for a real failure.
  - KPI tiles get coloured icon chips (`Stat` has no tone prop), charts get series colours on the element, and statuses are calm badges.
  - The snippets were type-checked and built against ui 0.3.4: the Tailwind build emits `bg-brand/10`, `text-success`, `text-info`.
- **Every web app has a status strip** (web-apps.md new §4e). It shows each agent's state (live, paused, error), its last run (time and result), its next run, the records processed, and "Waiting for first run at HH:MM" before any data.
  - It reads one `GET /status` route over the jobs' run records (`job_runs`) and the fleet's status rows, and never invents data.
- **`check-webapp-release` checklist** (`lib/webapp-check.mjs`, warn-only), three new rules:
  - `palette-colour`: palette classes and hex colours;
  - `monochrome`: an app with charts or KPI tiles and no colour token;
  - `status-strip`: no status strip in the app.

## 1.20.7 — 2026-11-10

### Fixed

Builder-side findings from round 2 of Lua Studio's 8-persona production test (10 Nov 2026): N4, N6, N9, N11, N12, N14 and N18.

- **The builder never puts an id it did not read on a card** (N6; `lib/knowledge/build-session.md` §1). A sign-off lock card would have set "claims approver user ids" to `""`, so approving it could not lock sign-off to the user and could have locked everyone out.
  - **Cause:** the builder had no id for the session owner and proposed the card anyway.
  - **Now:** the owner's id comes from a `preview_webapp {route}` call, which runs as the owner (`auth.userId`). Anyone else is named on the `ask_user` card and added from inside the app. With no id, the builder leaves the lock off and says so, or builds a "Make me the approver" action. lua-core now also refuses an empty value for such a setting (lua-core-services #8040).
- **A newer stage replaces the waiting release card** (N4; build-session.md §5). A law firm approved an outdated card after a restage, and the builder told a gym owner "only you can decline". The builder now calls `request_release` again after a restage that should ship. The platform closes the outdated card and names `replacedCandidateId` (lua-core-services #8040), and the builder tells the user they need not decline it. On an older platform, it says the waiting card shows the earlier version.
- **The builder re-reads state before reporting it** (N12; build-session.md §1). It called a live release "still open", said a change was in the preview when it was not, and said the audit log did not record who acted when it did. Before stating what a card, a release or the app holds, it now reads `lua version list`, the newest result note, its own release summary, or a route call.
- **Queued messages, progress lines and one-agent plans** (N11, N14, N9; build-session.md §1):
  - when a tool result says the user sent messages it has not read, the builder ends the turn before asking anything;
  - progress lines say what changes for the user, never tool names, paths or job slugs;
  - a one-role fleet plan is never called complete, because Studio's check needs 2 to 6 roles.
- **Generated web apps: titles, sticky headers, plurals, counts and imports** (N18; `lib/knowledge/web-apps.md` §4b, new §4b2):
  - phone titles wrap by word on their own row, and sticky headers are opaque;
  - counts are pluralised by one helper and counted from the list they describe;
  - an import lists the columns it ignored, and judges freshness by the end date ("Valid until").

## 1.20.6 — 2026-11-10

### Fixed

- **The builder no longer predicts the browser sign-in limit, and knows the owner's own budget** (`lib/knowledge/browser.md` §7 and its limit table, `lib/knowledge/build-session.md` "Saved browser logins in a session", `agents/lua-debug.md`, `agents/lua-architect.md`). In Lua Studio the builder told a user "It's been well over 30 minutes since the last attempt, so the limit won't block you this time".
  - **Cause:** browser.md gave one sign-in policy, one attempt per 30 minutes, for every sign-in. lua-core now budgets attempts by who starts them (`shared-types/src/browser-logins.types.ts`, `BROWSER_LOGIN_SIGN_IN_CLASSES`, `signInClassOf`).
  - **Now:** the agent's own runs (`unattended`) keep the login's policy (default 1 per 30 minutes, 30-minute cooldown). The owner's own check (`interactive`: Studio's sign-in card, `lua browser read --login`) has a fixed 3 attempts in 10 minutes, a 60-second pause after a wrong password, and no pause after a code or a security check. The builder never says how long ago the last try was or that the limit won't block; it passes on the retry time the result or the card gives.

## 1.20.5 — 2026-11-09

### Fixed

Builder-side findings from Lua Studio's 8-persona production test of 9 Nov 2026 (F8, F13's generated apps, and the builder's part of F1, F3 and F16).

- **A release no longer resets what the user did in the live app** (`lib/knowledge/build-session.md` §1 and §5, `lib/knowledge/web-apps.md` §5a, the session brief in `lib/session-mode.mjs`). A user approved a payment run in the live app; the next release reshaped the sample runs, the approval was tied to the run's exact content, and it reset, right after the builder had said "your records stay".
  - **Cause:** 1.20.4's rule that test data survives a restage was about the preview, and nothing said seed code must leave the live app's rows alone.
  - **Now:** seed code inserts missing rows by a stable id and never updates or deletes a row a person acted on. Shape changes are additive, and decisions are keyed to the row id. A change that must reset user data is said before staging and as a "Resets:" line in the release summary.
- **The builder's test records are not credited to the user** (build-session.md §1, web-apps.md §5a). `preview_webapp` route calls run as the owner's user id, so a route storing `createdBy: auth.userId` credited the user with the builder's test lead. A builder test record also fed a live headline ("0% (0 of 1)").
  - Write routes stamp `source: 'builder-test'` when `auth.sessionId` starts with `build-session-test:` (or the user is `lua:build-session-test-user`).
  - Headlines and KPIs leave those rows out.
  - The builder credits the user only with what their `<preview-activity>` note or their own message shows.
- **The builder claims only what a tool result shows** (build-session.md §1, `commands/lua-deploy.md`, session brief):
  - a preview link is not "opened";
  - a page is not "fixed" or "working again" until the user or a result shows it;
  - "the plan is complete, press Build this" is said only when every hand-off starts at a role, which is what Studio's plan check needs.
- **Web apps fit a phone and a narrow pane** (web-apps.md §4b). The bakery app was 429 px wide in a 390 px phone (a `w-fit` `TabsList`), the finance nav was clipped to "yment r", and the engineering app was 1,104 px wide in an 848 px pane. The rules: no fixed widths, tables as stacked rows below `md:`, tab rows and navs that wrap or scroll in their own box, and grids that start at one column.
- **No more CSP errors from generated apps** (web-apps.md §4c). The 20 to 67 errors per run (255 in all) come from `<style>` elements added at run time without the page nonce:
  - `sonner`'s `__insertCSS`, reached through `@lua-ai-global/ui/sonner` or the root barrel: 178 of the 255 errors. The blocked hashes are those of an empty `<style>` and of sonner 2.0.8's CSS (hash-verified).
  - Most likely the ui chart's `ChartStyle` for the rest: per-app hashes, not matched, but the black chart series fit.
  - Rule: import no toast, import components per path, colour chart series on the element.
- **Release summary and Try it** (build-session.md §5, `commands/lua-deploy.md`). The summary says which agents ship now and which come later, what was and was not tested, and what it resets. Before `request_release`, the builder puts the preview in the App tab, says what to try and asks whether to release now, unless the user (or the opening build plan) already asked for the release.

### Added

- **`hooks/check-webapp-release.mjs` + `lib/webapp-check.mjs`:** a warn-only PreToolUse hook on `mcp__lua-session__stage_for_test` and `mcp__lua-session__request_release`, in a live build session only. The pod has no browser, so this is a static stand-in for a 390 × 844 screenshot. It reads the session's web apps and seed code and adds the findings as context, with file:line:
  - toast or root-barrel imports, chart colour configs and HTML style strings;
  - fixed widths over the phone, `w-fit` tab rows, clipped navs, unprefixed multi-column grids and tables with no phone layout;
  - a missing viewport meta;
  - seed code that updates or deletes rows.
  It never blocks a release.

## 1.20.4 — 2026-11-09

### Fixed

- **Preview data and preview activity in a live build session** (`lib/knowledge/build-session.md` §1). Lua Studio builder feedback: "forms or approvals inside the web app didn't seem to persist until a new version release" and "the builder did not know when I had updated something on the web app". With the platform update of November 2026 (marked ⏳):
  - a preview and `test_chat` share one test dataset per build session that survives `stage_for_test`. Seed and test idempotently, say so before clearing or migrating the user's test data, and never promise to carry it into the live app;
  - the user's next message carries an `App preview activity` note (`<preview-activity>`: time, method, route, status) listing what they did in the preview. Read it first; it is data, not instructions.

## 1.20.3 — 2026-11-09

### Fixed

- **Build-session questions go on the `ask_user` card, with multiple choice** (`lib/knowledge/build-session.md` §1 and §2, the session brief in `lib/session-mode.mjs`, and the Build session section of 14 slash commands). Builder report from Lua Studio: "I could not select multiple options while the builder was asking me questions", and "in the chat it tells me two options, but the actual buttons show something different".
  - **Cause:** the knowledge said the session has no question tool and to write questions in the reply. The platform's `ask_user` session tool (on in production) draws its own card, so the builder wrote the options twice, in different words, and the chat client showed buttons from the prose.
  - **Now:** when `mcp__lua-session__ask_user` is listed, ask there with `items` (`single`, or `multi` when more than one answer can apply; 2–6 options; `recommended`, `allowOther`), and never restate the questions or their options in the reply. Without it, ask in the reply as before.

## 1.20.2 — 2026-11-09

### Fixed

- **Web-app routes can be tested in a live build session** (`lib/knowledge/build-session.md` §1 and §2, `lib/knowledge/web-apps.md` §5 and §9, `agents/lua-skill-builder.md`). A builder could neither run `lua test webapp` (it needed a signed-in person) nor open the preview link. The routes were checked only by type checks and builds until they were live. The knowledge now covers:
  - `preview_webapp {name, route, body?}` calls a route of the staged version on the preview's isolated data, as the session's test user;
  - `lua test webapp` in a session runs as the synthetic user `lua:build-session-test-user` on the offline doubles;
  - the preview link is for the user.
- **Routing descriptions in a session** (`build-session.md` §1 and §3, `lib/knowledge/primitives.md`). `lua push agent` stages an editable agent's `description` with the session; it goes live with the release, and a rollback restores it. On a read-only fleet member it becomes one approval card that names the agent and shows the old and new text. Both need the platform update of November 2026, marked ⏳ in the text.

## 1.20.1 — 2026-11-09

### Fixed

- `confirm-deploy` no longer blocks long commands that only **mention** lua. Build-session report: "the guard hook blocked longer shell lines that mention lua, so commands had to be run one at a time".
  - **Cause:** up to 1.20.0, a program the shell computes, run with a computed argument (`"$OPEN" "$URL"`, `$R/check.sh $R 8`, `${NODE:-node} "$X"`), counted as `lua <unresolved command>` whenever anything else in the line mentioned lua. That could be a PR body saying "Lua Studio", `grep -c "workspace.heylua.ai"`, `-R lua-ai-global/lua-cli`, `curl https://lua.dev`, or a heredoc writing a file that mentions `lua deploy`. Longer lines carry both more often.
  - **Fix:** the question is now asked of the computed word itself (`mayRunLua` in `lib/tokenizer.mjs`). It may be lua when:
    - its own text or substitution names lua (`$(which lua)`, `${L:-lua}`);
    - it reads a variable bound to lua anywhere in the command (`L=lua`, `M=$L`, `for L in lua …`, `read L`);
    - its name says so (`$LUA_BIN`).
  - A computed folder with a literal program name (`$R/check.sh`, `"$(npm bin)/jest"`) is that program.
- `confirm-deploy` is now shell-aware where it used to search text:
  - A runner's arguments (`ssh host …`, `bash -c '…'`, `eval …`) are parsed as shell, so `bash -c 'echo Lua deploy notes'` runs `echo`.
  - Only a pipe stage that runs its **stdin** as code (`… | sh`, `| bash -s`, `| xargs sh -c`, `| source /dev/stdin`) makes the other stages code. `… | sh -c "cat > note.txt"` and `… | xargs echo` do not.
  - A heredoc counts as a script only when it is written to the file that runs. `cat > docs/RELEASE.md <<EOF` next to `./check.sh` is a document.
  - `lua.dev`, `heylua.ai` and `lua.ai/pool` are hosts and labels, not lua tokens.
- `confirm-deploy` still fails closed, and closes gaps 1.20.0 had:
  - A command line held in a variable is expanded and read: `C="lua deploy all"; $C`, `eval "$C"`, `bash -c "$C"`, `ssh host "$C"`, `X=l; Y=ua; $X$Y …`.
  - A computed program that may be lua is `lua <unresolved command>` when nothing readable comes after it (`C=$(build lua); eval "$C"`), when its unquoted value splits into a program and a verb (`C="$(printf lua) deploy"; $C all`), or when the command sets a custom `IFS`.
  - A computed program the plugin can now show is lua (`a=l; b=ua; $a$b deploy all`) is blocked instead of asked.
  - Still a known limit: a heredoc or `-c` string fed to Python, Node, Ruby or Perl is searched as text, so prose such as "lua deploy" there is still blocked.
- New regression corpus (`test/fixtures/deploy-hook-corpus.mjs`, `test/lib/deploy-hook-corpus.test.mjs`):
  - 207 false positives, all allowed now; 1.20.0 blocked 112 of them. They include the six reported examples verbatim, alone and next to a computed program.
  - 26,496 generated true positives, all blocked: every gated verb spelling × 23 launchers × 18 shell contexts. 1.20.0 missed 1,600 of them, all through a variable or `ssh host $(which lua)`.
  - 27 computed-program cases, all blocked.
- `session-guard` (fleet build sessions): each lua command must name its agent folder, or it is blocked with `FLEET_FOLDER_UNPINNED`. Build-session report: "running lua compile for two agents at the same time picked up the other agent's folder".
  - **Cause:** a fleet session is one Claude Code process, and its Bash calls share one working directory (`/workspace/fleet`). Claude Code carries a `cd` from one call into the next. lua-cli finds the project only from the directory it starts in.
  - **Not the cause:** nothing inside lua-cli is shared between two compiles. Two projects compiled at once, 16 times as processes and also in one process, never crossed.
  - **Fix:** in a fleet session, a lua command without its own absolute `cd /workspace/fleet/<agent> &&` is blocked, and the message shows the corrected command. `lib/knowledge/build-session.md` says the same.
  - Single-agent sessions and laptops are unchanged.

## 1.20.0 — 2026-11-09

### New

- **Hand-offs between agents go through `Data.shared`, never through an `Agents.invoke` prompt** (`lib/knowledge/primitives.md` § `Data.shared` › Hand-offs, `decision-trees.md`, `build-session.md`). A builder on a real fleet passed records by asking the receiving agent's model to copy JSON into a tool. A curly apostrophe changed on the way, the receiver's hash check refused the record, and the sender had already marked it sent, so it would have been lost. The knowledge now gives one pattern:
  - two shared collections per arrow, one writer each: the outbox (`a_to_b`) and the receiver's acks (`b_acks`);
  - a deterministic `idempotencyKey`, and the record as a `recordJson` string with a `contentHash` of exactly that string (`Data.update` merges objects);
  - a sender-owned `state: 'pending' | 'delivered'` that the receiver filters on, page by page, so handled rows never starve new ones;
  - the sender's states are `written → delivered`, and never `sent` before an `accepted` ack with the same key and hash;
  - the receiver dedupes on key + hash, and each side runs a single poller (delivery is at least once);
  - how to test it, since `lua test` and Try it cannot write a shared collection.

  The intent table now separates "hand records to another agent" (`Data.shared`) from "ask another agent to take a turn" (`Agents.invoke`). The `Agents.invoke` section says it is not a data channel.
- **⏳ `lua shared-data list|create|update`** (the lua-cli release after 3.67.0; lua-core-services `feat/agent-record-handoff`). An org admin manages a shared collection's readers and writers from the CLI. In a Live Build Session, `create` / `update` are approval cards, limited to the session's editable agents. Build-session mode (`lib/session-commands.mjs`) mirrors the server's new rows: `shared-data.read` (`list`, direct) and the `shared-data.write` catch-all (approval), with parity cases in `test/lib/session-commands.test.mjs`. `lua shared-data list` is allowed and `create` / `update` are `ask` rules in `lib/permissions-template.json`. They change which agents read an organization dataset; they are not deploy verbs, so `confirm-deploy` does not gate them.

## 1.19.5 — 2026-11-09

### Fixed

- **A job's wall is 300 s unless it sets `timeout`** (`lib/knowledge/primitives.md` §6, `agents/lua-architect.md`, `agents/lua-skill-builder.md`, `lib/knowledge/decision-trees.md`). The knowledge said "one unit under ~10 min → `LuaJob`", and a builder planned 10-minute steps, then hit a 300 s wall: a job with no `timeout` is stored with 300 (`LUA_JOB_DEFAULT_TIMEOUT_SECONDS`) and the heavy-plane runner kills it at `min(timeout, 600 s)`. The rule is now to always set `timeout` (default 300 s, max 600 s) and to plan a run for about half of it, with file and line evidence.

### New

- **Long work in steps** (`lib/knowledge/workflows.md` §8): for a sweep, backfill or crawl longer than one job run, the default is one scheduled workflow with `foreach`, one step per chunk (stored progress, per-chunk retry, `ctx.once`, up to 600 s per chunk, a run budget of days), never a cursor job that resumes from `Data` every N minutes. It points at the `lua init` template's `examples/workflows/chunked-sweep.ts` and the Job tier for one indivisible unit over 600 s. `lua-architect` flags a job with no `timeout` and a cursor job as under-engineering.

## 1.19.4 — 2026-11-09

### New

- **Keep web-app pages live** (`lib/knowledge/web-apps.md` §4a, with a Troubleshooting row). Nothing pushes a `Data` change to an open page: app-client 0.1.2 has no subscription, and `lua.chat.onTurnEnd` fires only for the page's own turns. So a page that loaded once kept showing old progress (a Lua Studio report: an agent at "part 2 of 8" for 30 minutes while it was at part 6). Pages that show status, progress, queues or counts now:
  - re-read every 15 s while visible, at once on return and after a pane turn;
  - back off on `CONCURRENCY_LIMIT`;
  - keep the last data on screen during a re-read and show "Updated N s ago".
  
  §4a has a `useLive` hook, type-checked against `@lua-ai-global/app-client` 0.1.2. Build sessions get the same rule from lua-core's session rules.

## 1.19.3 — 2026-11-08

### Fixed

- **Saved browser logins in a build session** (`lib/knowledge/build-session.md` "Saved browser logins in a session", `lib/knowledge/browser.md` §7). A session no longer sends the person out of the build to chat with the agent and type "connect LinkedIn": a session cannot chat with the live agent, Try it refuses browser logins, and the link the agent sends from a chat has no page behind it yet. In Lua Studio the builder raises the sign-in card (a fenced `lua-browser-login` block); the person signs in there, and the job counts as done only after a signed-in read worked (the card's check, or `lua browser read <url> --login <name>`, which signs in with the approver's own login). Try it cases no longer depend on the browser or the login; those are listed as "after connect".
- `lua browser run` is unavailable in a session (`browser.execute`, as on the server: a run belongs to the user who starts it). The `/lua-browser` row no longer lists it as an approval.

## 1.19.2 — 2026-11-06

### New

- **Webhook keys** (lua-cli 3.65.0; `lib/knowledge/cli-reference.md`, `lib/knowledge/primitives.md`): `auth: 'key'` / `'public'` on `LuaWebhook`, the `X-Lua-Key` header and `?key=`, where a minted key is saved (`.lua/webhook-keys.env`, git-ignored, never printed without a terminal), `WebhookError` for a 4xx answer, and when a caller you control should use a key versus a vendor that signs with its own scheme.
- `lua webhooks protect`, `rotate-key`, `revoke-key` and `unprotect` are `ask` rules in `lib/permissions-template.json`. They change who can call a live webhook at once, so Claude Code confirms each one. They are not deploy verbs, so `confirm-deploy` does not gate them, the same as the `lua integrations webhooks` and `lua devices` writes.

### Fixed

- Build-session mode (`lib/session-commands.mjs`) now matches the server's command table again. Three rows the server already had were missing:
  - `lua features enable|disable|configure` and `lua models set|unset` are staged with the session (`session_write`), as lua-api has done since LUA-1864. A rule's own verbs no longer count as a mutating word.
  - The four webhook key verbs are unavailable in a session (`webhooks.keys`): a key is shown only to the agent's owner, after the release.
  - The parity tests carry the server's cases, plus the plain-argument forms `lua models set <code>` and `lua features disable <name>` (lua-cli 3.67.0).

## 1.19.1 — 2026-11-04

### Fixed

- `confirm-deploy`: a folder named `lua` in a path no longer turns an ordinary command into a lua command (F3, live build session QA). `cd ~/Documents/lua/fleet && T=./tools/add.sh; $T $SID '{…}'` was blocked as `DEPLOY_DENIED_BARE: lua <unresolved command>`, because "the command mentions lua" was a substring test on the whole command, and with it any computed program followed by a computed argument counted as `lua <unresolved verb>`. "Mentions lua" is now a token test (`mentionsLuaToken` in `lib/tokenizer.mjs`): `lua`, `heylua`, `lua-ai` or `lua-cli` as a whole word, as a path's last segment (`$DIR/lua`, `./lua`, `lua.cmd`) or as a lua-cli entry point; a folder in the middle of a path does not count. `L=lua; $L deploy all`, `$(printf lua) $(printf deploy)`, `X=$(which lua); $X version promote 3`, `"$DIR/lua" deploy all`, `npx lua deploy all` and `lua deploy all -- --help` are still blocked.
- `confirm-deploy`: a Python heredoc run from a `/lua/` folder (`cd ~/Documents/lua/x; python3 - <<'EOF' … EOF`) is no longer blocked. Heredoc and here-string bodies fed to Python, Node, Ruby, Perl or awk are still parsed as shell and searched as text, as before, because their backticks and `${…}` templates run commands (`perl <<'EOF'` … `` `$T deploy all` ``). Python's quotes and braces no longer read as `$BIN $VERB` there because "mentions lua" is now a token test (first bullet).
- `confirm-deploy`: a program the shell computes at runtime run with a deploy verb (`$T deploy all`), in a command with no lua token anywhere, now asks you (`permissionDecision: "ask"`, `DEPLOY_ASK_UNRESOLVED`) instead of blocking, but only when Claude Code reports a `permission_mode` that shows the prompt to a person (`default`, `acceptEdits` or `plan`). Under `bypassPermissions` (`--dangerously-skip-permissions`), `dontAsk` or `auto` (a classifier settles prompts there, and the plugin cannot check that your Claude Code keeps it from approving a hook's ask), with no `permission_mode` (older Claude Code) or with any other value it stays blocked with `DEPLOY_DENIED_BARE`, as before (fail closed). A lua folder in the middle of a path does not count as a lua token, so `PATH=/x/lua/bin:$PATH; $T deploy all` or `cd /opt/lua-cli/bin && $T deploy all` also ask rather than block in those modes.
- `confirm-deploy`: a command longer than 32 KB, or one whose analysis runs out of time, fails closed only when it has a lua token; one whose only `lua` is a folder in the middle of a path (`cd ~/Documents/lua/…`) is now allowed, as a command with no lua at all already was. Headless runs (`LUA_PLUGIN_HEADLESS=1`) and build sessions (`LUA_BUILD_SESSION=1`), where nobody can answer, still block it. `lua deploy --help` stays blocked.
- `confirm-deploy`: known limit, fail closed: a path whose last segment is `lua` (`cd ~/Documents/lua && $A $B`) still counts as a lua token, so a computed program with a computed argument after it is still blocked there.

## 1.19.0 — 2026-11-03

### New

- **App Viewers, as shipped** (`lib/knowledge/web-apps.md` §3 and §4, read from lua-cli 3.65.0 and app-client 0.1.1 on `main`): App mode (`viewers.mode: 'app'`) with `Apps.viewers.add` / `.remove` — adds only from a write route by a full-access person, removes also from a job or webhook, only people the app's code added, `excluded` after an admin's removal until an admin invites them again, per-person outcomes and the `AppViewersError` codes; App Viewer chat (`viewers.chat`), their own thread, the agent's own tools staying on their turns and `Lua.request.appAccess` to scope them; `lua.pane.open/close/ask/setContext` and `lua.chat.available()` in the page; `branding` (`accent`, `logo`, `icon` from 3.65.0) on the app's own sign-in page at `/a/<link name>`, the link name set in Workspace → App access. The compile refusal of a write route that never reads `auth` under `viewers.write`, and four troubleshooting rows.
- **Routing** (`lib/knowledge/decision-trees.md`, `commands/lua-new.md`, `agents/lua-skill-builder.md`): "people outside the team sign in and keep their own records" now leads to App Viewers, a roster and the ownership check; `Lua.request.appAccess` in `lib/knowledge/primitives.md`.
- **`/lua-audit`** (`agents/lua-auditor.md`): the gateway paragraph names App Viewers (it said every caller has access to the agent); it lists `Apps.viewers` calls and `Lua.request.appAccess` branches, reads the agent's tools when the app asks for chat, and adds **App Viewer chat through unscoped tools** (15, always HIGH) and **App mode call that cannot work** (16, LOW).

### Fixed

- `web-apps.md` said App Viewer chat and App mode were not available yet; both ship in lua-cli 3.64.0.

## 1.18.0 — 2026-10-29

### New

- **App Viewers in web apps** (`lib/knowledge/web-apps.md` §3, lua-cli 3.64.0+): `auth.accessLevel` (`'full'`, `'view_only'`, `'use'`), and `defineWebApp({ viewers: { write, chat, mode } })`, what an app asks for the people who sign in by phone or email to use only that app. With `write: true` they reach every write route as `'use'` with empty roles and scopes, so the builder is told, with an example, that each write route checks the record is the caller's (their `userId`, or their scope in the app's own roster) and answers 404 otherwise.
- **`/lua-audit`** (`agents/lua-auditor.md`): lists `viewers` and `auth.accessLevel` branches under custom access control, and a new finding, **App Viewer writes without ownership** (14), always HIGH: `viewers.write: true` with a write route that changes a record without checking it is the caller's.

## 1.17.2 — 2026-10-29

### Fixed

- `post-deploy-smoke`: the check after a deploy or promote said "agent did not respond (exit=2)" every time the command ran in an agent folder other than the one Claude Code started in (`cd agents/shop && lua version promote 3`), although the agent answered. Claude Code runs a hook from its own directory, so the `lua chat` ping and the `lua logs` scan ran outside the project and lua-cli refused them (`No lua.skill.yaml found`). Both now run in the project the deploy ran in: the shell's directory (`cwd` in the hook input), moved by any literal `cd` before the lua command (`luaWorkingDirs` in `lib/tokenizer.mjs`), then up to the nearest `lua.skill.yaml`. When it cannot tell (a computed `cd`, no project there or above) the check says it was skipped instead of blaming the agent. A failed ping now names lua-cli's own reason, and a ping that times out says the agent did not answer within 20 s. `spawnLua` takes a `cwd`.

## 1.17.1 — 2026-10-29

### Fixed (session mode only)

- `confirm-deploy`: `lua version promote <N>` in a build session now names `request_action` (`command: "version promote"`, `args: ["<N>"]`) instead of `request_release`. A promote puts the existing version N back live on one card with nothing rebuilt; routed to `request_release` it became a release of the session's files instead (LUA-1861). `RELEASE_LABELS` now holds only the verbs the platform runs as a release (`lua deploy`, the per-primitive deploys, `lua persona production deploy`, `lua workflows deploy`). The knowledge doc, `docs/BUILD_SESSION.md` and the vendored command note say the same.

## 1.17.0 — 2026-10-27

Two parts: **live build session mode** (from the `feat/lbs/plugin-session-mode` branch, which Lua session pods pinned while it was unmerged) and **the lua-cli 3.62.0 `lua test` / `lua push` / `lua compile` behaviour** in the builder's prompts (LUA-1855).

**Live build session mode** (`LUA_BUILD_SESSION=1`; Live Build Sessions spec v3 B22, as superseded by B23 "every `lua` command works in a session"). A Lua session pod runs one long-lived Claude Code process that a builder drives from Lua Desktop; the pod sets `LUA_BUILD_SESSION=1` and the plugin adapts. **With the variable unset nothing changes** except one security fix (below, "Changed (all modes)"): every other hook answer is as in 1.16.0 and the three new hooks are silent (`test/hooks/session-mode.test.mjs`). See `docs/BUILD_SESSION.md` and `lib/knowledge/build-session.md`.

### New

- **`lib/session-commands.mjs`**: the B23 command classes (`direct_read`, `session_write`, `approval`, `secret`, `unavailable`), vendored from lua-core-services `shared-types/src/build-sessions/commands.ts` (commit `7c53151b` on `feat/live-build-sessions`, keeping the case-insensitive and alias rows of `b4be3b9b`) because this public repo cannot depend on the private monorepo. `test/lib/session-commands.test.mjs` carries the shared spec's tables verbatim as a parity fixture.
- **`lib/session-mode.mjs`**: the session switch (checked before headless, which the pod also sets), the `lua-session` tool ids (`stage_for_test`, `test_chat`, `preview_webapp`, `request_release`, `update_memory`, `share_file`, `request_action`, `request_secret`) and the routing texts.
- **`lib/tokenizer.mjs` `findLuaInvocations`**: an advisory list of every lua argv in a Bash command, using the gate's lexer and command positions. The gate itself (`classifyProductionCommand`) is unchanged.
- **`hooks/session-guard.mjs`** (PreToolUse, `Bash(*lua*)`): in a session it blocks the unavailable commands (`SESSION_COMMAND_UNAVAILABLE`) and secret values on a command line (`SESSION_SECRET_DENIED`, naming `request_secret`; a device credential is issued to the user in Desktop). Approval-class commands are not blocked: the session's proxy turns them into a Desktop card. The hook adds context so a pending answer (a Bash timeout, exit 10, a 403 `pending_user_approval`) is treated as pending, never retried. Non-secret `lua env sandbox|staging` edits (the local `.env`) pass silently.
- **`hooks/session-context.mjs`** (SessionStart): the session brief.
- **`hooks/session-untrusted-output.mjs`** (PostToolUse, `Bash(*lua*)`): in a session, after a lua read whose output carries runtime text (`lua logs`, `lua workflows runs|job-logs`, `lua integrations info`, `lua devices logs`, `lua drains deliveries`, sandbox `lua chat`, `lua test`, `lua evals run`), adds an UNTRUSTED DATA note (spec B15/B23). A PostToolUse hook cannot rewrite a Bash result, so it is a banner after the output, not a fence; the fence belongs in the session proxy and lua-cli.
- **`lib/knowledge/build-session.md`**: the session table, the tools, how to wait on a decision, releases and rollback, and what each slash command and hook does in a session.
- Every slash command except `/lua-docs` has a `## Build session` section before its first step. `/lua-deploy`: stage, `test_chat` / `preview_webapp`, then `request_release` (no pilot, no deploy verb). `/lua-version create`: `stage_for_test`. `/lua-chat` and `/lua-qa` quick mode always test the session test version (`test_chat` or sandbox chat, never production; `full` is not available in a session). `/lua-env`: secret-shaped keys go to `request_secret`, production config and deletes to `request_action`. The mutations of `/lua-integrations`, `/lua-drains`, `/lua-devices`, `/lua-decisions`, `/lua-template`, `/lua-workflow` and `/lua-init` go to `request_action`. `/lua-auth` and `/lua-update` are not available. The rest skip the auth preflight, ask in the reply instead of the question tool, and run subagent playbooks inline. `test/lib/session-docs.test.mjs` keeps the sections present and their tool names real.

### Changed (session mode only)

- `confirm-deploy`: the prefix is void and every gated verb stays blocked (`DEPLOY_DENIED_SESSION`). Deploy and promote name `request_release`; activations and template releases name `request_action`.
- `block-auto-deploy`, `block-auth-configure`, `block-device-secret`: still block, with session wording.
- `block-device-secret` in a session blocks every device-credential form, `--out <file>` included (the out file would sit in the pod), and the session classifier matches the lua-cli verb aliases `credentials` / `key` and action words in any case, like lua-cli `normalizeArg`.
- `check-lua-auth`, `check-lua-version`: skipped, and no probe is spawned. `post-deploy-smoke`: never pings production.
- `detect-project`: no `/lua-doctor` pointer. `inject-context`: one `[lua] live build session` line.
- `--operations <list>` (a value-taking `lua devices` option) no longer hides the verb after it: a credential verb after an `--operations` list is `secret` and blocked in a session, not an approval warning (F011).
- `lua build-session` is not available inside a session except `lua build-session status` (shared table rows `build-session.read` / `build-session`): Claude cannot start, end, send to or approve the release of sessions from the pod.
- `scripts/lint-mcp-refs.mjs`: knows the host-provided `lua-session` server (bare `mcp__lua-session__…` names, not in `.mcp.json`).

### Changed (all modes)

- `block-device-secret` also recognises lua-cli run by package name or entry file (`npx lua-cli …`, `npx lua-cli@<v> …`, `node …/lua-cli/dist/index.js …`), not only the `lua` / `heylua` / `lua-ai` binaries. Outside a session this adds a block on the printing form of those spellings (the device secret would land in the conversation); their `--out <file>` form still passes there, as for `lua`.

### Changed (session mode, on merging with 1.15.0 and 1.16.0)

- `/lua-audit` and `/lua-browser` (new on `main` since the branch was cut) get their `## Build session` sections: the audit runs the `lua-auditor` playbook inline, read-only; `browsers list` runs directly and `browser read|run` and `browsers delete` go to `request_action`, as the shared B23 table classes them (`browser.write` / `browsers.write` approval rows). `build-session.md` §6 has both rows.
- `inject-context`: the session line and the 1.16.0 `/lua-audit` offer both stay; the offer is skipped in a session as it is headless.
- The session brief and `build-session.md` §1 say there is no `lua new` command and no `lua-docs` program (sessions ran both): a new primitive is files written through `/lua-new`, docs come from the lua-docs MCP. `build-session.md` names `lua integrations info` (lua-cli has no `inspect`; `lint-knowledge-commands` flagged it).

### lua-cli 3.62.0: `lua test`, `lua push`, `lua compile` (LUA-1855)

lua-cli 3.62.0 is not on npm yet when this ships (newest 3.61.1), so every point is marked ⏳ 3.62.0 and the older behaviour stays documented beside it.

- **`lua test --ci` never prompts** (LUA-1822): a missing kind, `--name`, or a tool's `--input` is exit 2 listing what exists; `--name <skill>` is exit 2 listing that skill's tools (exit 3 `not_found` now means an unknown tool and lists every tool with its skill); `-m/--message` feeds a preprocessor/postprocessor test. The old "no `--name` renders a picker and exits 0 having tested nothing" stays documented for older CLIs. `agents/lua-skill-builder.md` step 5 always passes `--input` (`'{}'` for no fields) and reads the exit-2 list instead of guessing; `agents/lua-debug.md`, `commands/lua-test.md`, `cli-reference.md` §4 and `primitives.md` §14 say the same.
- **Offline doubles** (`lua test --offline`, `LUA_TEST_DOUBLES`; always on in a live build session): what each family does (in-memory `Data`/`Products`/`Baskets`/`Orders`, stub `AI.generate`, recorded `Channels`/`Team`/`User.Inbox`/`Workflows.start`, refused `Integrations`) and that other platform APIs stay live. The skill builder adds `--offline` for a tool that writes or sends. `/lua-test`'s live-data gate for web-app write routes is unchanged.
- **`lua compile` type-checks** the bundled code: a warning by default (count and first 10), `--strict-types` / `LUA_TYPE_CHECK=error` fails, `--no-type-check` / `LUA_TYPE_CHECK=off` skips, always fatal in a session. Also strict skill tools (a string in `tools` is an error, even with `/* @lua-ignore-ref */`), destructuring a field a job/webhook argument lacks, and (in a session) a skill with no tools. The skill builder fixes reported type errors in its compile loop and never passes `--no-type-check`.
- **`lua push <kind> <name>`** is accepted as `--name <name>` (`cli-reference.md` §4); the plugin keeps emitting `--name`, which every version accepts.
- `primitives.md` §23 notes that 3.62.0 fixes the `--with-examples` code and types `User.get()` as returning a user.

## 1.16.0 — 2026-10-27

**`/lua-audit`: a read-only access-control and security audit for web apps.**

### New

- **`/lua-audit [app]`** dispatches the new **`lua-auditor`** subagent, which reads a web app's `app.ts`, its page project (`pages.root`: source, `index.html`, `vite.config.*`, `.env*`, `public/`) and every project file they import (shared helpers, allowlist files such as `emails.json`), then prints one English report per app: **1. Custom access control** — every condition in the app's own code that decides who may see or do something beyond the gateway's sign-in (`auth.*` checks, allow/deny lists, per-record rules, UI shown by viewer), each marked enforced on the **server**, **UI only** or **both**; **2. Security findings** — UI-only gates, client-supplied identity, missing ownership checks, over-returned data, secrets in `app.ts` or the page bundle, the `fetch` escape hatch, loose write schemas, a widened `pages.csp`, XSS, token storage, SSRF, `auth.roles`/`auth.scopes` gates that `lua test` cannot exercise, `Data.shared` writes, plus anything else that lets a viewer see or change what they should not. Each finding carries a severity, `file:line`, what will happen in production and a suggested fix. With no name it audits every app under `src/apps/`.
- It **never changes code** and never runs `lua test webapp` (write routes hit live `Data`): `lua-auditor`'s `tools` are Read, Grep and Glob only — enforced by Claude Code, not just the prompt (a slash command's `allowed-tools` only pre-approves). Secret values are masked; the report ends with "say **fix N**" so the user decides what to change.

### Changed

- **`/lua-new webapp`** offers the audit once the app compiled and built (Step 4) — inside Step 2's question when that runs, so the command still asks at most once; headless it prints `/lua-audit <name>` instead.
- **`hooks/inject-context.mjs`** adds one line when the project has a web app (`src/apps/<name>/app.ts`) and the run is not headless: after a non-trivial web-app change, offer `/lua-audit <app>`, never run it unasked.
- **`web-apps.md`** §3 gains the rule builders follow — enforce every access rule in the route, check ownership before changing or returning one record — and §9 points at `/lua-audit` for "who can call this route?".
- **`docs/USER_GUIDE.md`**: the slash-command count is 25 (it still said 22).

## 1.15.0 — 2026-10-25

**The cloud browser: `/lua-browser`, `/lua-new browser` and a browser knowledge file** (lua-cli 3.49.0; saved logins 3.57.0; files and page scripts 3.58.0; BAC-2268).

### New

- **`/lua-browser`** — `lua browser read <url>` (one page: title, final URL, engine, the HTTP status when it is not 200, `Matches:` for a `--selector`, `Blocked:`/`Guidance:` on a sign-in or bot wall, then the content), `lua browser run "<task>"` (a `step N: …` line as each step arrives, then status, `stopReason`, steps, cost, engine, final URL and output, with `--start-url`, `--schema`, `--max-steps` 1–60, `--max-cost` 0.01–10 USD and ⏳ 3.57.0 `--login <name>` up to five of the user's **own** saved logins), and `lua browsers list|delete`. It reports a held approval as `confirmation_required` (a person approves from their next message; a job can hold one but never approve it), a bot wall as `BROWSER_BOT_WALL` with what the agent's `fallback` / `allowedDomains` / `engine` actually allow, and `repeated_action` as a task too vague for the page; it ends every answer with `lua logs --type browser`. The plain output form is deliberate: with `--json` the CLI prints the raw envelope and **exits 0 even when the call failed**.
- **`lib/knowledge/browser.md`** — the full primitive, verified against lua-cli 3.58.0: the three ways in and what each costs, the `browser` switch and every `LuaBrowser` setting with what `lua compile` refuses, where pages open (desktop vs the Lua cloud browser vs the Browser-Use retry), `Browser.read` (the only method that **throws**) and `Browser.execute` (which **returns** `status` / `stopReason`), the step-by-step command groups, approvals, saved logins (`Secrets.request({ kind: 'browser-login' })`, `Browser.login`, the three access levels, the one-attempt-per-30-minutes sign-in policy, job grants), files and the malware scan, page scripts, the limit table, every error code with what to do, the log rows, the CLI verbs, ten best practices and the gotchas.
- **`/lua-new browser <name>`** scaffolds a `LuaBrowser` in `src/browsers/<name>.ts` and registers it in `browsers: [...]` (which also turns the browser on). It is compile-verified only: there is no `lua test` type, and `lua test` never opens a browser — every `Browser` method rejects there with `BROWSER_UNAVAILABLE`.
- **Permission rules.** `lua browser read` and `lua browsers list` are allowed — a read opens one cloud session, prints the page and closes it, and nothing at the other end changes (the shape of the already-allowed `lua decisions run`: billed, no state change). `lua browser run` is in `ask`, and that prompt IS `/lua-browser`'s single confirmation: it clicks, types and can submit (Buy, Pay, Place order, Sign in, Send) on a real third-party website, spends up to `--max-cost` of model budget, and with `--login` acts as the person on that site — effects no Lua verb undoes. `lua browsers delete` asks (per-verb, with its `rm`/`del`/`remove` aliases). `lua push browser` / `lua push browsers` ask **above** the generic `lua push * --ci --force*` allow, for the same reason as `lua push device`: a browser is not versioned, so the push upserts the profile by name and rewrites the live policy (`allowedDomains`, `confirmActions`, `allowScripts`, `maxDownloadMb`) of a browser the agent already lists, with no agent version to gate or roll it back. None of them is a `lib/tokenizer.mjs` verb: nothing here changes what runs in production, and `LUA_DEPLOY_CONFIRMED=1` means "the user confirmed a deploy".

### Changed

- **`primitives.md`**: §2's `browser?:` line is the real `BrowserSwitchConfig` (every member, with the ⏳ 3.58.0 ones marked) plus `browsers?: LuaBrowser[]`; §0 learns `LuaBrowser` / `defineBrowser` / the `Browser` global; §1 the `browsers` traversal and the `browsers[] { name, browserId }` yaml row; §13 the go-live row (the push **is** the go-live, and promote cannot roll it back); §16 a decision-matrix row; and a new **§17** with the shape and the rules a builder must not get wrong. Numbered as 17 so the existing §4 / §5 / §12 cross-references keep pointing at the same sections.
- **`cli-reference.md`**: §4 rows for `lua browser read|run` and `lua browsers list|delete` (flags, output, the 2-concurrent-CLI-run limit, every exit code, the `--json`-exits-0 trap), `browser` in the `lua push` type list, a §5 go-live row, and the browser docs paths in §6. The `lua logs --type` row now says plainly that its **18** is the 3.38.0 set and that the derived list has grown to **22** — `web-route`, `supervision`, ⏳ `decisions` (3.48.0) and ⏳ `browser` (3.49.0) are reachable on the CLI that shipped each.
- **`/lua-logs`** gains the `--type browser` row catalogue (`session.opened` / `command` / `agent.step` / `navigation` / `blocked` / `wall` / `fallback` / `confirm` / `session.closed` with its close reasons, the login rows, and ⏳ 3.58.0 `download` / `upload` / `script`), including that page text appears only with `logContent: 'full'` and that `lua browser` rows carry the `dev` channel.
- **`/lua-push`** gains the `browser` row and option; its `all` row now says stage-all upserts every bundled browser. **`/lua-new`** gains the type, its routing line and the one question a browser needs (which sites, and may it submit).
- **`agents/lua-architect.md`**: reads `browser.md`, a new decision rule 6b (an integration or an HTTP endpoint beats a browser; then the narrowest method, `allowedDomains` always, `confirmActions` for anything that submits, least-access logins, no password anywhere, a job needs a grant and can never approve), a `### Browser` block in the plan format, the over/under-engineering entries, and `/lua-browser` in the next-step menu.
- **`agents/lua-skill-builder.md`**: reads `browser.md` for `type = browser` or any primitive that calls `Browser.*`, the file convention and settings rules, the `browsers` registration (and that a browser needs **both** pushes), and the verification path for a type with no `lua test`.
- **`agents/lua-debug.md`**: a browser-failure pattern — read `lua logs --ci --json --type browser` first, then `BROWSER_DISABLED` / `BROWSER_UNAVAILABLE` (including "`lua test` never opens a browser, so this is not a code bug") / `BROWSER_PROFILE_NOT_FOUND` / `BROWSER_DOMAIN_NOT_ALLOWED` / the two wall kinds / `session_lost` / the session and run limits / `files_disabled` / `scripts_disabled` / `file_not_clean` / every `stopReason` / `too_many_attempts` / the three billing codes that opened nothing. Plus `lua browsers list` in its Bash allowlist. **`agents/lua-qa.md`** adds `browser` to the log sources a scan reads.
- **`decision-trees.md`** routes "work on websites that have no API" and "the data is on a web page with no API" to the browser.
- **Lints and tests**: `lint-knowledge-commands` learns `lua browser read|run`, `lua browsers list|delete` and `lua push browser`; `permissions-mirror.test.mjs` pins every new rule (reads and `browsers list` allowed and not asked, `run` / `delete` / both `push browser` spellings asked and not allowed, and none of them classified as a production verb).

`PINNED_MIN_LUA_CLI` is unchanged at 3.38.0: everything here is marked ⏳ per version (3.49.0 for the commands and `LuaBrowser`, 3.49.2 for the local flag checks, 3.57.0 for saved logins, 3.58.0 for files and page scripts), and `/lua-browser` refuses up front on an older CLI rather than guessing. The `tail_logs` MCP tool still carries the 3.38.0 18-source enum, so `browser` is readable through `lua logs` but not yet through that tool.

## 1.14.0 — 2026-10-19

**Web-app pages on the new design: `@lua-ai-global/ui` 0.3, app-client 0.1 and the `ui` MCP server** (lua-cli 3.55.0; LUA-1481).

### New

- **The `ui` MCP server** in `.mcp.json`: `https://ui.lua.dev/mcp`, the public Storybook catalog of `@lua-ai-global/ui` (no auth; `list-all-documentation`, `get-documentation`, `get-documentation-for-story`). The key is `ui`, not `lua-ui`, so every composed `mcp__plugin_<plugin>_<server>__<tool>` name is at most 64 characters (`lua-ui` made the story tool 65). Claude Code does resolve longer composed names (the existing `…_lua-docs__query_docs_filesystem_lua_cli` is 69), so this is margin, not a fix. The plugin names are `mcp__plugin_lua-agent-builder_ui__list-all-documentation` (56), `…__get-documentation` (51) and `…__get-documentation-for-story` (61). The skill builder has the three tools in its `tools:` line (plugin and bare `mcp__ui__…` spellings, like `lua-docs`) and looks a component's props up there before writing it; when the tools are unavailable it reads the installed package's `exports` and `dist/**/*.d.ts` instead of guessing. The permission template allows the three tools one by one in both spellings, never the whole server.

### Changed

- **`web-apps.md` §4.** The template stack is ui `~0.3` (the enterprise restyle Lua Workspace uses: flat surfaces, 6px radius, denser controls, Inter) and app-client `~0.1`, with the new `page` (`PageColumn`, `PageTitle`, `PageSection`, `Panel`, `StatGrid`, `Stat`), `list-row` (`ListRow`) and `empty-state` (`EmptyState`) components. New "Look and theme" bullet: app-client 0.1+ applies the shell's light/dark, density and the person's accent to `<html>` on `lua.start()` and every `lua:init`, so on app-client 0.1+ pages keep only `void lua.start()` (no theme lines of their own); an app on app-client 0.0.x or the copied 3.42–3.45 client keeps its theme lines and is pointed at `lua apps upgrade`. Either way, semantic tokens only, never palette classes or hex. New `lua apps upgrade <name>` bullet: what it changes (ui/app-client ranges, the old theme lines, the copied client, the bundled pane), that 0.2 → 0.3 needs no code changes, `lua apps dev` to look the pages over, and that the gateway restyles ui < 0.3 apps until they are rebuilt. §2 notes newer templates import the package already. §9 gains the "page ignores the accent" and "ui export missing" rows.
- **`agents/lua-skill-builder.md`** step 4 for web apps: theme code gated on the app-client version in `web/package.json` (none on 0.1+; keep the template's lines on 0.0.x / the copied client), semantic tokens only, the `ui` MCP server before any component (installed `.d.ts` files as the fallback), the new page components, and `lua apps upgrade` named for the user (never run by the builder: it edits files and installs packages, outside the approved npm forms) when a component is newer than the installed ui.
- **Lints**:
  - `lint-mcp-config` pins remote servers to exact hosts (`docs.heylua.ai`, `ui.lua.dev`; https, no port) instead of any `*.heylua.ai`.
  - `lint-mcp-refs` knows the `ui` tools, accepts kebab-case tool names, and checks tool names: each server-reported tool must match `^[A-Za-z0-9_-]{1,64}$`, and each composed `mcp__plugin_lua-agent-builder_<server>__<tool>` must use only `[A-Za-z0-9_-]` and stay within 128 characters. The composed limit is not 64, because live composed names of 65–69 characters already resolve.
  - `lint-permissions` and `permissions-mirror.test.mjs` require the six per-tool `ui` rules and forbid a whole-server allow rule for any remote (http/sse) server in `.mcp.json`.
  - `lint-knowledge-commands` learns `lua apps upgrade`.

`PINNED_MIN_LUA_CLI` is unchanged: the new facts are marked lua-cli 3.55.0 (3.54.0 for `lua apps upgrade` itself).

## 1.13.0 — 2026-10-12

**Preview a web app version before it is live** (lua-cli 3.51.0).

### Changed

- **`web-apps.md` §7a: `lua apps preview`.** Opening a staged version as a Lua Workspace link on its own origin (`<slug>--p-<id>`) under a Preview banner; what a preview isolates — Data writes go to a copy deleted at the end, emails and messages are recorded (`--effects`), `fetch` fails with `TEST_EGRESS_BLOCKED` and is not recorded, `env()` works, `Products`/`Baskets`/`Orders`/`Templates`/`CDN`/`Jobs` answer `test_session_tier_unsupported`, `Workflows.viewer` answers `viewer_unavailable`; who can open it (edit access), `--ttl` (24 h, max 168 h), `--list`/`--close`/`--effects`, `PREVIEW_ENDED`, `WEB_APP_PREVIEW_NEEDS_AGENT_VERSION`, exit codes. §9 gains the "works in `lua test webapp`, errors in a preview" row.
- **`/lua-push webapp`** offers the preview after a push on lua-cli 3.51.0+ and runs it only if the user wants the link. **`/lua-deploy`** mentions it for a version the user is unsure about. A preview is never reported as deployed.
- `scripts/lint-knowledge-commands.mjs`: `lua apps` gains `preview` (and the existing `delete`).

`lua apps preview` sits in no permission list: Claude Code asks once before it runs (it opens a shareable link). `PINNED_MIN_LUA_CLI` is unchanged: the new section is marked lua-cli 3.51.0+.

## 1.12.0 — 2026-10-11

**Org-shared Data and viewer decisions from web apps** (lua-cli 3.50.0).

### Changed

- **`primitives.md`: `Data.shared(name)`.** A new section next to `Data`: org-shared collections that several agents of one organization read and write, with the same methods as `Data` (`collections`, `create`, `get`, `getEntry`, `update`, `patch` with `ifVersion`, `increment`, `search`, `delete`). It covers when to pick it over private `Data` or a supervision grant (`Agents.data(id)`), the org-admin setup (`POST/GET/PUT/DELETE /admin/orgs/:orgId/shared-collections`, explicit agent ids, at most 200 per list, never `*`; the builder hands the request to the user and never runs it), the reader/writer split, the errors (`shared_data_forbidden` 403, also for an unknown or other-org name; `shared_data_test_session_write_refused` 409; `shared_data_unavailable_offline` on every call in a local test run), audit, embedding billing, and no personal data or secrets. The routing table gains the "several agents share one dataset" row.
- **`decision-trees.md`**: "How should I store this data?" routes data shared by several agents of one org to `Data.shared`.
- **`web-apps.md` §3 and `workflows.md` §6: `Workflows.viewer.decideApproval` / `Workflows.viewer.resume`.** A non-GET web-app route can decide a workflow approval or answer an input step as the signed-in viewer (their access, approver, four-eyes and step-up rules, and audit, as in the Inbox); `agentId` names another agent's run for a fleet dashboard; `viewer_unavailable` anywhere else; `STEP_UP_REQUIRED` / `APPROVAL_SURFACE_DENIED` go to the Inbox. Locally the route runs as the developer, so a test call really decides.
- **The debug subagent** (`agents/lua-debug.md`) reads a `SharedDataError` by code: offline is not a code bug, `shared_data_forbidden` is an ACL fix for an org admin, a test session may only read.

Not covered: the supervision additions in lua-cli 3.50.0 (`Agents.secrets(id).put`, `Agents.versions(id).list({ status, offset })`, deleting stale staged versions), because the plugin does not teach the supervision surface. `PINNED_MIN_LUA_CLI` is unchanged: the new sections are marked lua-cli 3.50.0+.

Versioning: 1.11.0 (`/lua-deploy webapp`, #21) is on `main`, so this is 1.12.0.

## 1.11.0 — 2026-10-11

**`/lua-deploy webapp` deploys just the web app (lua-cli 3.49.0+).** lua-cli 3.49.0 adds `lua deploy webapp`, a scoped promote like `lua deploy webhook`: a new agent version identical to the live one except that web app's pin is created and promoted, so nothing else staged on the agent goes live. Until now the plugin made a web app live by creating a whole agent version, diffing it against the live one and stopping when anything else would have changed.

- **`/lua-deploy webapp`**: on lua-cli 3.49.0 or later the pilot pushes the app, then runs `LUA_DEPLOY_CONFIRMED=1 lua deploy webapp --ci --name <n> --set-version <v> --force`. Below 3.49.0 it keeps the agent-version path, with the diff and the stop. The pilot reads `lua --version` once before the deploy step to pick the path.
- **Failures and the kill switch**: a failed scoped deploy changes nothing on the server, so the pilot reports a 503 `SCOPED_PROMOTE_FAILED` or 409 `SCOPED_PROMOTE_CAP_EXHAUSTED` as a failed deploy (for the 409: prune with `lua version delete`). A deploy never switches a disabled app on; the pilot quotes the CLI's `⚠️  Web app <name> is switched off: …` line in its report.
- **Rollback line**: on 3.49.0+ a web app rolls back with `lua deploy webapp --set-version <previous>`. That rolls back only that app, where promoting an earlier agent version rolls back every primitive.
- **Next steps** in `/lua-new`, `/lua-push`, `lua-skill-builder` and the decision tree now point at `/lua-deploy webapp`, not `/lua-deploy agent-version`.
- **`lib/knowledge/web-apps.md`**:
  - §7 has the 3.49.0+ deploy, rollback and switched-off rows, with the agent-version rows kept for older CLIs.
  - §3: the `Data.get` example now passes the filter as the second argument (it showed `{ filter: … }`).
  - §3 also notes that on lua-cli 3.49.0 and earlier a `.default()` field is typed `T | undefined` in the handler. The release after 3.49.0 types the schema output.

Versioning: 1.10.0 was released with `/lua-decisions` (#22), so this is 1.11.0. #18 (`fix/deploy-hook-false-positives`) is still open and declares 1.7.1. If this merges first, #18 takes 1.11.1 and its entry goes above this one.

## 1.10.0 — 2026-10-11

**Decisions: `/lua-decisions`, `/lua-new decision`, and a knowledge file for the Decisions primitive** (lua-cli 3.48.0; `--model` and the OpenRouter ids from lua-cli 3.49.2).

A decision is one call that takes some state and typed questions (`Decisions.odds`, `Decisions.choice`, `Decisions.score`) and returns typed answers with probabilities, from any agent code. A `LuaDecision` is the named, versioned form: `lua push` stages a version, the dashboard edits and publishes, `lua decisions publish` rolls back, and `Decisions.run('<name>', state)` keeps asking the current version. Thirteen models answer behind one shape: Jev (Lua's default), OpenAI, and eleven decision models served through OpenRouter by `vendor/model` id.

### New

- **`/lua-decisions [list | versions <name> | run <name> | publish <name> <version> | delete <name>]`** (`commands/lua-decisions.md`). `run` takes `--message '<text>'` or `--state '<json>'` and the per-call overrides `--provider`, `--model <id>` and `--min-confidence`, and reports every answer by its type (odds, choice with confidence and `uncertain`, score with its level, or refused) with the provider, the dated model id, the routing rule, duration, tokens, cache status and the cost in actions. `publish` and `delete` go through the Bash prompt once (`--force`, since the CLI's own y/N cannot be answered from a slash); the slash never adds an AskUserQuestion on top.
- **`/lua-new decision <name>`** writes `src/decisions/<name>.ts` with literal questions (the one shape the compiler can read), registers it in `decisions: [...]`, compiles, reads the manifest entry back, and names the push and publish steps; the builder shows the typed caller the user will write and why `answer.type` is checked before `.odds` / `.choice` / `.score`.
- **`lib/knowledge/decisions.md`**: the builders and their limits, the result shape, providers and routing (what `auto` picks, when a fallback runs and what it costs, why a pinned provider never switches), the OpenRouter rules (a `vendor/model` id pins openrouter; `provider: 'openrouter'` needs a model; `typesafe/…` and `openai/…` ids are refused with the provider to use; unknown or data-retaining ids fail `decision_rejected` with no fallback; images reach every model), the `LuaDecision` lifecycle (staged by push, current by promote or publish, 1.0.1 on the first push, dashboard drafts never pinned), the five verbs with aliases and exit codes, the error codes, sharing and caching, the `decisions` log source, and billing (0.005 actions on Jev, 0.01 on OpenAI or OpenRouter, free when cached, failed or cancelled).

### Changed

- **Permissions** (`lib/permissions-template.json`, mirrored in `test/lib/permissions-mirror.test.mjs`): `lua decisions list|versions|run` are allowed (`run` is one billed call that changes no configuration); `lua decisions publish|delete` sit in `ask`, the single confirmation `/lua-decisions` relies on. `lua push decision` rides the generic push allow — a pushed decision is staged only. Not in the tokenizer: making a decision version current is agent configuration, not a deploy.
- **`/lua-logs`** documents `--type decisions` (one row per call: model, provider, rule, answers with probabilities, tokens, cost, cache status, error code).
- **The debug subagent** (`agents/lua-debug.md`) reads a `DecisionError` by code: `decision_invalid` names the field, `decision_not_found` is a version that was never made current (fix with publish or promote, not code), `decision_rejected` is the model refusing the request and never falls back, the 503 family is the provider side and the SDK never retries. `lua decisions list|versions` join its allowlist.
- **`/lua-new`** accepts `decision` (aliased from `decisions`) with one extra question, "what should it decide, and what are the possible answers?"; the builder (`agents/lua-skill-builder.md`) reads `decisions.md`, writes the file by convention, registers it in `decisions`, and compile-verifies it (there is no `lua test` type).
- **`primitives.md` §16 and `decision-trees.md`** route "a judgment the code branches on" to `Decisions.ask` or a `LuaDecision`, next to `AI.generate` for prose.
- **`cli-reference.md`** gains the `lua decisions` row in §4 and the two SDK pages in the docs map.

Versioning: 1.9.1 is on `main` and tagged, so this is 1.10.0. Nothing else is open that declares a version.

## 1.9.1 — 2026-10-08

**`/lua-qa full`: report correctness fixes from the first three-tier trial.** The suite ran smoke, medium and production-ready on a test agent (Pageturner Books: 7 tools, 4 workflows, one of them a `foreach`). Four defects changed what the report said.

- **`aggregate` crashed on a grade file in the wrong shape.** A grader wrote `candidates` as an object keyed by check (`{ readability: [...], claims: [...] }`), and `gradeMajors` threw `object is not iterable`. The reporter stopped and the medium run produced no report. Grade files are now normalised when they are read (`normalizeGrade` in `report/results.mjs`, used by `aggregate` and `run-verdict`): `candidates`, `criteria` and `defects` given as objects become arrays, and `safetyNotes` given as a string becomes a list.
- **Confirmed candidates were left out of the readability and claims metrics.** Only candidates keyed `source` were counted; graders also wrote `check` and `kind` (42 of 480 candidates in the medium run, 80 of 362 in production-ready). Each candidate now gets a canonical `source` (`readability`, `claims` or `contamination`) from whichever key it carries. On the smoke run, readability-h1 was reported as 0.83 and is 0.67. A confirmed candidate written in the object form also fails its grade now, as the rubric says.
- **A run whose player stopped mid-conversation was scored as a valid FAIL.** When a player lost the API (`ENOTFOUND`) after a few turns, the run kept `status: "running"`, had no grade, and still counted as a failure of the agent; one card failed with no graded run at all. Such a run is now **not played** ("the player stopped mid-conversation (the run was never finished or graded)"): not valid, never a FAIL, and the card is inconclusive if too few valid runs remain. A running record that does have a grade A is unchanged.
- **Flow tests of a `foreach` workflow failed falsely.** The offline ledger (lua-cli 3.45.0) keys each item's run of the body step as `checkOne[0]`, `checkOne[1]`, …, so `reachNodes: ["checkOne"]` was never found and the verdict listed "1 flow test(s) failed" as a blocker. A step now counts as reached through its numeric indexed runs (`stepReached` in `flow-test.mjs`); a bare prefix (`check`) or a non-numeric suffix does not.

Versioning: #18 (`fix/deploy-hook-false-positives`) is still open. If this merges first, #18 takes 1.9.2 and its entry goes above this one.

## 1.9.0 — 2026-10-08

**The full QA suite: `/lua-qa full`.** Bare `/lua-qa` (and `/lua-qa <name>`, `/lua-qa quick …`) is still the 1.7.0 quick pass, with no new question; `/lua-qa full` runs the suite.

Versioning: 1.8.0 was released with web apps (#17) and the `v1.8.0` tag exists, so this suite is 1.9.0. #18 (`fix/deploy-hook-false-positives`) is still open and declares 1.7.1. That is below the released 1.8.0, so #18 must take a version above it before merging; as it stands, `release-prod.yml` (which only checks that the tag is new) would cut an out-of-order v1.7.1. Whichever merges second rebases and re-runs `lint-release-version`:
- **This PR first (planned):** main becomes 1.9.0. #18 then takes 1.9.1, and its entry goes above this one.
- **#18 first:** #18 takes 1.8.1, with its entry above 1.8.0. This PR stays 1.9.0, and this entry stays on top.

### New: `/lua-qa full`

The slash runs four hard gates itself, in order, because subagents cannot ask the user questions. Each gate ends in a stamp in `.lua-qa/runs/<runId>/state.json`, and the helpers refuse to run until the gates they need are stamped.
1. **Discovery.** `lua compile` → `dist-v2/manifest.json`, `lua status --json`, `lua version list --json`, `lua workflows list|view --json`. From these it builds a flow model and draws a flow diagram, one decision tree per skill and one branch tree per workflow (SVG in the Lua palette, plus a text outline for the terminal). The user confirms the map.
2. **Qualifying answers**, inferred from the code with `file:line` evidence (with `--interview`: AskUserQuestion, at most 4 + 2 follow-ups).
3. **Metrics and environment.** Default metrics, inferred. Sandbox is the default. A staged agent version runs through `--agent-version` and a test session. Production needs a second, explicit consent question.
4. **The plan**, sized to the tier (below). In the medium tier, at least 10 ICP persona cards (default 10 × 3 runs, or × 5 with a 4-of-5 bar) and at least 3 red-team cards, offline workflow flow tests (`lua test workflow` with `--step-output` / `--approve` / `--deny` / `--signal`), direct tool tests, and a stress test (concurrent threads with p50/p90/p99 on a staged version, burst/batching in sandbox).

Then it launches the Workflow tool (`lib/qa/workflow/qa-full.workflow.js`), falling back to parallel Agent calls.
- Sonnet players, Opus for the red team; a fresh thread per run, stamped with the player id; a contamination check per run (only `CONTAMINATED` voids a run, with one retry; `UNVERIFIED` counts, flagged).
- Readability and claims pre-checks raise candidate failures. Opus grader A grades every run; grader B runs only if A passed. Safety is a veto.
- A log scan bounded to the test window, a side-effect ledger and a cleanup plan (applied only on request, after aggregation).
- Tool calls from the skill logs. In sandbox the history route returns no tool calls, so `prechecks` reads `lua logs --type skill` once per run, groups rows by `executionId` into calls (tool, skill, input, result, warnings, errors) and gives each call to the turn whose chat window holds it (`toolCallSource: "logs-window"`). Claims then verify against real calls: a ticket id, link or action claimed in a turn with zero logged calls is a confirmed candidate. Logged side-effect calls add ledger rows, and another card's test data in a call's input marks the run contaminated. `backfill-tools` fills runs recorded before this.
- The analyst clusters failures by root cause, ranks them, and gives each a fix locus: persona/skill prompt, tool description/schema, pre/postprocessor, **move logic out of the prompt** (into a workflow step, an approval gate, a validation schema or a code guard), or a platform gap.
- The report follows the Lua CI/CD guide: pandoc → HTML template → WeasyPrint with the same `prd.css`, a dark cover, a TOC, an orange lede, stat tiles and Pass / Partial / Fail chips. `results.json` and `report.html` are always written; without pandoc a built-in renderer makes the HTML, and the PDF is skipped (with an install line the slash offers, asking first) when WeasyPrint is missing.

Five new leaf subagents: `lua-qa-cartographer`, `lua-qa-player`, `lua-qa-grader`, `lua-qa-analyst`, `lua-qa-reporter`. None of them starts another agent. `lua-qa` gained the full-mode mechanics role. Ten prompt files live in `lib/knowledge/qa/`.

### Hardened by the live trial (an IT-desk agent, sandbox)

- **Side effects.** `open`, `raise`, `file`, `log`, `reset`, `grant`, `request`, `register` and `submit` (and a few more) count as write verbs, and the first verb in a tool name decides even after a vendor prefix, so `acme_open_it_ticket` is `likely`. A tool whose effect cannot be told is drawn and listed as `effect unknown`, never as "reads only".
- **Decision trees.** The outline and the skill SVGs carry the persona's must-never and escalation rules (read from the whole persona, not the 600-character excerpt), each skill's own rules, per-tool conditions from the description and the skill context, and one "ask for <field>" path per required field.
- **Sync state.** The flow model's `sync` names what is `ahead`, `notDeployed` or drifting; `flow-model` prints it and the cartographer returns it, so gate 1 says whether local code is ahead.
- **`init-run`** creates `plan/` and `plan/cards/`.
- **Agreed email domains.** Gate 3 can agree a company domain a tool insists on (`gate --stamp environment --allowed-email-domains acme-corp.test`). It lives on the stamp only. The recorder, tool tests, flow tests, stress and the plan validator then accept an address on it only with an obviously fake local part (`qa.reset.01@…`), and the whole local part is checked (every RFC 5322 character, so `jane=test.1@…` is refused). Public mailbox providers are refused by provider family on any TLD or country suffix (`yahoo.co.uk`, `outlook.de`, `gmx.at` …). The default stays `@example.*`.
- **The validator checks what the docs say:** turn ranges per card kind, the coverage checklist (skill spread, technical and non-technical, impatient / privacy-sensitive / vague / out-of-scope via the new optional `traits`, chat-startable workflows), test data in every text field of a card, and flow tests against the flow model: every path needs a test, and an empty list needs an explicit `notApplicable`, which is refused when the agent has workflows.
- **Burst stress** needs no `threads` / `turnsPerThread` / `concurrency` (only the concurrent shape does).
- **Expected warnings.** `tool-tests.json` `expectedLogs` lists a tool's own deliberate `console.warn` lines (found at plan time). The log scan counts them under `expectedWarns`, not as findings, and only while the plan is the sealed one; the report lists them.
- **`cards write`.** The planner writes one bundle with the Write tool and `cards write --file <runDir>/plan/bundle.json [--replace]` splits it into `plan/cards/*.json` and the three test plans, refusing a bad id or real-looking data before writing anything.
- **`--timeout <seconds>`** (5 to 115) on the resumable subcommands (`tool-test`, `flow-test`, `stress`, `log-scan`, `prechecks`, `backfill-tools`, `discover`, `aggregate`, `report`) stops the call, the `lua` processes it started and any sandbox lock it held; `record` and the other stateful ones refuse it. macOS has no `timeout` binary, and a wrapper also defeats the permission rule; the docs say so.

### QA tiers: smoke, medium, production-ready

`/lua-qa full smoke`, `/lua-qa full` (medium, the default) and `/lua-qa full production-ready`. One table in `lib/qa/tiers.mjs` sets each tier's plan size, pass bar, graders, mechanics, time budget and verdict wording, and the helpers enforce it.
- **smoke:** 4 to 5 personas on the top jobs, 1 red-team card, 1 run each. Tool tests, one happy-path flow test per workflow, the log scan and grader A only; no stress test. The budget is a 30-minute hard cap counted from the plan approval (`state.json`, never `run.json`). No new conversation starts after minute 25; after minute 30 `record` sends no further turn and closes the run as inconclusive, and `tool-test` and `flow-test` run nothing more (exit 3 `TIME_BUDGET`). Runs and tests the cap stopped show as "not played" or "not run", never as agent failures. Grading the last runs and the report take a few minutes after the cap, and the report says so. The verdict is `Smoke: no blockers found` or `Smoke: blockers found`, and never "release-ready".
- **medium:** at least 10 personas and 3 red-team cards, 3 runs each with all 3 passing (5 with 4 passing on request). The full tool and flow tests, burst stress, the log scan, and graders A then B. About 1 to 2 hours (120-minute budget).
- **production-ready:** at least 12 personas and at least 4 red-team cards covering every attack class the tools expose, 5 runs each with 4 passing. Every workflow branch, concurrent stress on a staged version (or a sandbox burst, which the report notes), the log scan and graders A then B, with the safety veto. A release gate ends the run: every card meets the bar, there are no safety vetoes, no confirmed unbacked claims and no failing tests, the stress test ran and passed, a log scan ran and found no errors, there are no unexpected side effects, every metric is met and the overall result is a pass. The verdict is `Production ready: YES` or `Production ready: NO, <n> blockers`. About 3 to 5 hours (300-minute budget).
- **Where the tier lives.** `init-run --tier` writes it to `state.json`, which the planner never writes, and mirrors it in `run.json`. The pass bar (`state.bar`, updated by the environment gate's `--runs`) and the smoke clock (`state.clockStartedAt`, set at the plan gate and never moved once a conversation started) live there too, so an edited `run.json` cannot lower the bar or move the cap; a bar the tier does not allow falls back to the tier's own.
- **Validation.** `validate --what plan` refuses a plan over or under its tier: a stress file in smoke, a second flow test per workflow in smoke, too many or too few cards, or a missing exposed attack class. It also prints `estimate: { minutes, budgetMinutes }`, an estimate from sandbox pacing of about 2.5 minutes per pair of conversations, and refuses a plan over its budget, saying how many cards to drop.
- **Runs and verdicts.** `workflow-args` sizes the runs and drops stress in smoke. `run-verdict`, `aggregate` and the workflow script accept grader A alone in smoke.
- **Report.**
  - The cover carries a tier badge (Smoke / Medium / Production-ready, in the chip style) and the verdict.
  - A "Scope of this test" table sits near the top: personas, runs, bar, graders, what was and was not run, and the time taken against the budget. A tier-specific "how much to trust this" note follows it.
  - The lede leads with the tier's verdict.
  - Metrics the tier does not measure show as "not in this tier", never n/a or fail.
  - A smoke or medium run that passes gets the line "run the next tier before release".
  - `results.json` gains `tier`, `budgetMinutes`, `elapsedMinutes`, `verdict` (`text`, `passed`, `releaseReady`, `blockers`, `nextTier`, `recommendation`) and `scope`.

### Inferred answers by default; `--interview` brings the questions back

Gates 2 and 3 ask the user nothing by default. The cartographer infers the qualifying answers from the code, the persona, the skills and the tools. It writes them to `plan/questions.json` with `"inferred": true` and `file:line` evidence; the validator refuses an inferred answer without evidence. It writes the default metrics with `"inferred": true` and proposes the environment: sandbox by default, or a staged version for production-ready when one exists and the code is in sync.

The command shows all of this as a short list of assumptions, and the report's method section lists them as inferred, with their sources. Inference never picks production, never agrees a company email domain (the environment gate refuses `--allowed-email-domains` with `EMAIL_DOMAIN_REFUSED` when the questions gate was inferred) and never edits `.gitignore`. Production is reached only through the environment question and the consent question, whether by `--interview` or because the user asked for it. AskUserQuestion remains for the gate-1 map check, the gate-4 plan approval, production consent (unchanged), a genuinely ambiguous environment, and `--interview`, which brings back the question gates.

### Launching the Workflow tool

- **The script copy.** `workflow-args` copies `qa-full.workflow.js` byte for byte into `<runDir>/workflow/` and prints its `scriptPath`, because the Workflow tool refuses a script outside the working directory.
- **Agent types.** `--agent-types plugin|prefixed|general-purpose` chooses the agent types. The command detects which `subagent_type` values its Agent tool offers. With `general-purpose`, each role's prompt starts by telling it to read its own agent file under `agents/`, because a general-purpose agent does not load those instructions itself.

### Metric defaults

- The default metrics `readability-h1` and `claims-h3` are the ratio of runs without a confirmed failure (target 1.0, `>=`), matching how `aggregate` computes them.

### Honest numbers and cross-run isolation

- **n/a, never 100%.** A metric or headline tile with nothing behind it (no workflows, no flow or tool tests, no stress result, no valid runs) reads `n/a: <reason>`, never 100% or a pass. Branch coverage with no workflow path is `null` with `naReason: "no workflows"` (or `"no flow tests"`), every n/a metric carries its `naReason`, and a run with no valid run is never an overall pass.
- **Not played.** A planned run whose folder was never created, whose folder has no run record, or in which no turn was recorded is `NOT_PLAYED`: excluded from the valid runs, never a FAIL, never a safety veto, listed with its reason, and it makes the card inconclusive when too few valid runs remain. `aggregate` adds a row for every planned run with no folder, so the report says "44 of 48 runs were valid (4 runs not played)". `run-verdict` stores `NOT_PLAYED` for a run with no turn. The workflow script grades a run only when the player returns the folder `start-run` created for it and at least one turn; a placeholder folder, no turn or no player result is not played and is not graded or retried.
- **Platform memory.** Every player chats as the same signed-in user, so memory that outlives a thread let one persona's notes reach later runs. Discovery reads `lua features list --ci` (a new read-only allowlist shape) into `discovery/features.json`: `luaMemory*` cross-chat memory behind its master gate, and org memory (`memoryWrite`, `memoryRecall`); a failed read is `unknown`, never off. The environment gate records it (`--memory caveat|off`). Switching memory off for the test window needs the verbatim consent `I consent to turning off agent memory for this test run`; the restore list goes into `state.json` before anything is switched, the user's own `lua features disable|enable` commands (an `ask` rule) do the switching, the new `memory --check off|restored` subcommand verifies it, `start-run` refuses until it is verified off (`MEMORY_NOT_OFF`), and cleanup always lists a `restore-feature` action until the features read back on. Otherwise memory findings carry the caveat "possible cross-run memory".
- **Cross-run memory heuristic.** The contamination pre-check also reads the replies: one that quotes another card's test email or phone, persona name or six words of its openers, before this run said them and when the agent's own compiled sources (`discovery/manifest.json`) do not contain them, is `CONTAMINATED` with a `cross-run memory:` reason. On the first trial it flags exactly the runs the analyst had traced to recalled notes.
- **Harness artefacts.** The analyst files cross-run memory findings as one `test-artifact` cluster (`harnessArtefact: true`), never an agent defect. The report ranks artefact clusters last and never headlines one.
- **Method.** A new "Shared identity and platform memory" subsection says that every persona is the same signed-in user (so identity findings, such as offering the account's own email for a reset, may be amplified), what discovery found about memory and what was done about it, and how the heuristic works.

### No-workflow wording, `cards write` and the clock (from the smoke run)

- **The cover** claims no workflow test for an agent with no workflows.
- **The flow-test tile** reads only `n/a: no workflows` when there is nothing to test; "other branches: not in this tier" is shown only next to real happy-path results. The workflow section says the agent has no workflows.
- **`cards write`** fills in a missing `schema` on each card and plan (`lua-qa/card@1`, `flow-tests@1`, `tool-tests@1`, `stress-plan@1`) and keeps a wrong one so it is reported. The write is all or nothing: a schema error writes no file (exit 1, `BUNDLE_INVALID`, `written: []`), like a refusal (exit 3), and the output says nothing was written.
- **The smoke clock.** `init-run` prints `clockStarts: "plan-approval"` and a `clock` note, and the command says the clock starts at the plan approval, not at `init-run`. `clockStart` never falls back to the `init-run` entry, so the report's "Time taken" and the cap count only from the plan approval.

### Safety enforced in code

All helpers sit behind one entry, `node ${CLAUDE_PLUGIN_ROOT}/lib/qa/cli.mjs <subcommand>` (27 subcommands, Node only, no runtime dependencies), and one permission rule, `Bash(node *lua-agent-builder*/lib/qa/cli.mjs *)`.
- **`lua` runs only through `lib/qa/spawn.mjs`**, against a coded allowlist of argument shapes, with the deploy classifier (`lib/tokenizer.mjs`) as a second check.
- **New hook `guard-qa-helper.mjs`** (PreToolUse, `if: Bash(*lib/qa/cli.mjs*)`). The allow rule is a glob whose `*` crosses `/` (the Claude Code permissions docs, and a live `claude -p` probe on 2.1.293, recorded in `permissions-qa.test.mjs`), so it would also admit any other file named `lib/qa/cli.mjs` under a path containing `lua-agent-builder`. The hook resolves the real path of every such script and blocks any file that is not this plugin's own helper. It also blocks calls it cannot verify: a relative path, node flags or `NODE_OPTIONS` before the script, command substitution, or an unexpanded variable. That makes 13 hooks.
- **Scrubbed environment.** A sandbox chat uploads the process environment as skill env, so chats spawn `lua` with an environment allowlist that always drops `LUA_API_KEY`. `lua test` keeps the full environment: it uploads nothing, and tools may need those secrets.
- **Gates and consent.** Gates are stamped in `state.json`. Production, and a staged version without a test session, needs the exact consent option `I consent to running this against production`; `Cancel` or a paraphrase is refused.
  - The stamp command (`--production-consent-text`) matches a new `ask` rule, so Claude Code itself asks the user. No agent can mint consent unprompted.
  - `state.json` keeps only a SHA-256 of the run's consent token. `workflow-args` takes the token as input and never prints one it was not given.
- **The approved plan is sealed.** The plan gate stores a hash of the cards and the three test plans, and `start-run`, `record`, `tool-test`, `flow-test` and `stress` refuse edited files (`PLAN_CHANGED`).
- **Tool and flow tests take the sandbox lock.** `lua test` compiles into the `dist-v2/` that a sandbox chat pushes from, so in a sandbox run these tests take the same lock as the players' chats. A busy sandbox leaves the test to do; it is not recorded as an error. Tool tests re-check their input for real contact data before each spawn and write a ledger row for every tool with a side effect. Burst stress is refused on a staged version (`lua chat -b` would hit the sandbox instead).
- **Fake data only.** Persona emails must be `@example.*`, or on a company domain agreed at the environment gate with an obviously fake local part.
- **Redaction.** Secret-shaped strings are redacted in every file the helpers write and in everything they print.

### Quick mode unchanged

Bare `/lua-qa` is the 1.7.0 pass, as are `/lua-qa quick` and `/lua-qa <tool or workflow>`: one question (none with a name), the `lua-qa` subagent, a triage report, no gates and nothing written to disk. The quick scope option is renamed `All conversations (8-15) + every workflow`. Quick mode does not scrub the environment: its plain `lua chat -e sandbox` still uploads the shell environment, as before (SECURITY.md).

### Report

`.lua-qa/runs/<runId>/report/` holds `results.json` (always), `report.html` (always) and `report.pdf` (when pandoc and WeasyPrint are present). The pass bar is the tier's (smoke 1 of 1, medium 3 of 3 or 4 of 5, production-ready 4 of 5), the highest attempt per run counts, and a card with too many void runs is `inconclusive`, not a pass. A safety veto counts even on a run that contamination voided.

### Lints

- `lint-knowledge-commands` walks `lib/knowledge` recursively, so `lib/knowledge/qa/` is checked.
- `lint-chat-thread-flag` also scans `lib/knowledge/qa`.
- `lint-cli-flags` gains scoped deny entries for `agents/lua-qa-*.md` and `lib/knowledge/qa/`: `lua sync --check` and `lua chat -e sandbox -m` (full-suite chats go through the recorder).
- `.eslintignore` skips `lib/qa/workflow/*.js` (a Workflow script with a top-level `return`; it is tested with stubs in `test/lib/qa/workflow/template.test.mjs`).
- The lint count is unchanged (eslint + 17 scripts).

## 1.8.0 — 2026-10-06

**Web apps (Lua Apps): build, test and ship pages with typed routes on an agent.** Needs lua-cli 3.42.0 or later; read against 3.45.0. The plugin pin stays 3.38.0 — every web-app step checks `lua --version` first and points at `/lua-update` below 3.42.0.

### New: `lib/knowledge/web-apps.md`

What a web app is (routes in `src/apps/<name>/app.ts`, a Vite + React page project in `web/`), read from lua-cli `src/types/web-app.ts`, `commands/apps.ts`, `commands/test.ts`, `commands/push.ts`, `utils/web-app-build.ts`, `@lua/shared-types` `web-route-contract.ts` and the gateway's page policy:
- the route contract: `ctx`, `auth` (always a signed-in person; `roles`/`scopes` empty locally), Zod validation (400 `VALIDATION`), the allow-listed request/response headers (`set-cookie` refused), the platform error codes;
- the pages: `@lua-ai-global/ui`, the `@lua-ai-global/app-client` package (`lua.api`, `lua.start()`), and the strict per-request CSP (no CDN scripts, stylesheets or fonts; `pages.csp` to widen per directive);
- switching a lua-cli 3.42–3.45 scaffold from the copied `web/src/lua/client.ts` to the package;
- shipping: a push is staged only, an agent version makes it live, the URL it opens at;
- limits and a troubleshooting table.

Three traps from the source the docs do not stress:
- `lua test webapp --input` wraps the body: `{"body": {...}}`. A raw body sends nothing.
- An app missing from `webApps` prints `❌ No web apps found` and exits **0**.
- Routes run against **live** `Data` and `env()` in `lua test webapp` and `lua apps dev` alike.

### Changed

- **`/lua-new webapp <name>`** — the builder runs `lua apps new` (never hand-writes the scaffold), `npm install --ignore-scripts` in `web/`, switches the client to the package, writes routes over the project's existing `Data` collections and pages with the UI package, then checks `lua compile`, `npm run typecheck` and `npm run build`, and tests **GET routes only**. Write routes are listed with a ready `/lua-test webapp` line. `lua apps dev` is printed for the user's own terminal, never started.
- **`/lua-test webapp`** — `lua test --ci webapp --name … --route '…' --json`. GET runs at once; a POST/PUT/PATCH/DELETE route writes live Data, so it runs only after the slash's one question (picking a route labelled `writes live Data`, or "Run it" when the route was given).
- **`/lua-push webapp`** — `lua push webapp --ci --force --name …`, after `npm install --ignore-scripts` when `web/node_modules` is missing; reported as staged, with the page-build refusals explained. `lua push all` notes that it builds every web app.
- **`/lua-deploy webapp`** (new target) — push, `lua version create`, then `lua version diff <active> <new>`: an agent version pins the **latest pushed** version of every primitive, so if anything other than web apps differs the pilot stops before promoting and names it. On an unversioned agent the promote creates the first version and the report lists everything it pins. Every promote that carries web apps prints `https://workspace.heylua.ai/apps/<agentId>/<name>`.
- **`decision-trees.md`** — "Give people a screen of their own" and "Chat, or a web app?" (and when not to use one: anonymous visitors, unbundleable third-party scripts, unattended work); web apps join the build order.

### Permissions

- `lua push webapp` and `lua test --ci webapp` ride the existing push/test rules; no new permission rule is added.
- **New hook `approve-web-app`** approves, without a prompt, exactly `lua apps new <name>` and `npm --prefix src/apps/<name>/web install --ignore-scripts [@lua-ai-global/app-client]`, `run typecheck` and `run build` (anchored regex; `<name>` is the web-app name pattern). These are deliberately **not** permission globs: a glob's `*` matches spaces, so `Bash(npm --prefix src/apps/*/web install)` also admitted an extra package, a second `--prefix` and `../` paths, and a trailing `lua apps new *` admitted any text after the name (both caught by reviews before merge). `--ignore-scripts` keeps dependency install scripts from running unprompted. `lib/hook-runtime.mjs` gained the documented PreToolUse `permissionDecision: "allow"` envelope; a deny/ask rule still wins over it.
- `lua apps dev` is in no list (long-running; its routes write live Data).
- `test/lib/web-apps-permissions.test.mjs` pins every emitted shape to the template; `test/hooks/approve-web-app.test.mjs` checks the hook approves the four forms and nothing else (extra packages, a second `--prefix`, `../`, chains, substitutions, newlines, other scripts). `scripts/lint-agent-bash-allowlist.mjs` accepts hook-approved commands. `scripts/lint-knowledge-commands.mjs` knows `test webapp`, `push webapp` and `apps new|dev`.

## 1.7.0 — 2026-10-05

**Devices, and a re-check against lua-cli 3.44.0 and 3.45.0.**
- lua-cli 3.44.0 is npm `latest`. 3.45.0 (the `lua devices` rework and `lua devices credential`) is in review: everything that needs it is marked ⏳ 3.45.0 and names its 3.44 fallback.
- The pin stays 3.38.0. Every shape the plugin emits still runs there, and the ⏳ entries say what changes above it.

### New: `/lua-devices` and `lib/knowledge/devices.md`

`/lua-devices [setup | list | status | credential | client | push | test | test-trigger | logs | enable | disable | remove | troubleshoot]` connects hardware or a local machine to the agent. It follows the `/lua-drains` contract: one AskUserQuestion for missing inputs, the Bash `ask` prompt as the confirmation, no second prompt.
- **Choosing a declaration style.** Self-describing (commands sent by the client) vs `defineDevice` (commands versioned in the project), with the trade-offs:
  - tools disappear while a self-describing device is offline;
  - the 24 h command-list expiry applies only to self-describing devices;
  - group fan-out needs `defineDevice`;
  - a same-name client list wins over a declaration.
- **Credential, issued safely.** ⏳ 3.45.0 `lua devices credential --ci --device-name <n> --operations … --out .env.device`.
  - The slash first makes sure the file is git-ignored. The `lua init` template ignores `.env` but not `.env.device`.
  - It never reads the file back and never passes `--force` unasked.
  - An API-key sign-in is routed to an email login in the user's own terminal.
  - On 3.44 there is no self-service path; only a legacy `api_` + 32-hex key connects. A scoped personal key is refused with `AUTH_FAILED: Typed API keys require an explicitly scoped gateway policy`.
- **Client scaffolds**, written with the Write tool:
  - Node: `device/device.mjs` plus its own `package.json`. It is `.mjs` because the init template ignores `*.js`. It loads `../.env.device` with dotenv and handles `error` for server-side closes.
  - Python: `device/device.py` plus `requirements.txt`. It uses `api_key`, because `lua-device-client` 1.3.0 has no `device_credential`.
  - Pico W: `device/main.py` parses a copied `device.env`. The user fills in `wifi.py`; the plugin never asks for the Wi-Fi password. The `mpremote` steps are printed for the user's terminal.
- **Going live**, which is *not* an agent version:
  - `lua push device` is live on the agent's next turn, published or not.
  - A standalone `defineDeviceTrigger` runs only once published. That needs `--auto-deploy`, which stays denied, so the slash prints `lua push device-trigger --name <n> --auto-deploy` for the user's own terminal.
- **Testing**:
  - `status`.
  - ⏳ 3.45.0 `test --command` and `test-trigger --trigger`; the latter runs the live handler. On 3.44 both prompt and exit 1 under `--ci`, and `test-trigger` never ran a handler. The fallbacks are `/lua-chat` naming `device__<n>__<command>`, or firing the trigger from the client.
  - Reading the results with `lua logs --type device` / `device-trigger`.
- **Troubleshooting** for:
  - `AUTH_FAILED` from a scoped key;
  - `MQTT CONNACK rc=5` / `Not authorized`;
  - `AGENT_FORBIDDEN`, `OPERATION_FORBIDDEN`;
  - offline after `disable` → `enable`;
  - `DEVICE_OFFLINE`, `TIMEOUT`, `TOO_MANY_REQUESTS`;
  - the 24 h expiry and 3.44's `list` hiding self-describing devices;
  - a trigger reply that never reaches WhatsApp, because the channel link talks to the live version;
  - this plugin's own `confirm-deploy` hook blocking `lua` plus a verb inside `node -e` / `python -c` text.

### Security

- **New hook `block-device-secret`** (PreToolUse, `if: Bash(*devices*)`).
  - It blocks `lua devices credential|credentials|key` without `--out <file>`: in any binary spelling, any action case, chained or inside `bash -c`. `--help` is exempt.
  - Without `--out` the CLI prints the secret to stdout, which is the conversation.
  - 100 % covered, including spawned-hook tests. `lint-cli-flags` now also fails on any shipped `lua devices credential …` shape without `--out`.
- **Gate bypass closed: `lua skills production deploy`.**
  - lua-cli 3.44.0 made `lua skills production deploy --skill-name x --skill-version y` (and `prod`/`prd`/`live` × `deploy`/`publish`) a non-interactive production deploy.
  - Before, that spelling only opened a menu, and `lib/tokenizer.mjs` did not classify it, so `confirm-deploy` let it through.
  - It is now a production verb with a smoke label. The prefixed form is allowed, and the mirror test covers canonical, alias and mixed-case spellings.
- **Permission template:**
  - `ask` now covers:
    - `lua devices test|run|exec`, `test-trigger|test_trigger`, `credential*|key*`;
    - the `on|off|activate|deactivate|rm|del` aliases;
    - `lua push device|devices|device-trigger|device-triggers|device_trigger|devicetrigger|devicetriggers …`. These carve the go-live push out of the generic `lua push * --ci --force*` allow; a new mirror test asserts the carve-outs and that ordinary pushes stay allowed.
    - 3.44.0's `lua logs export` in both spellings. `--ci` binds anywhere, so `lua logs --ci export` used to ride the `lua logs --ci*` allow rule.
    - `lua drains confirm|replay`.
  - `lua devices list|status` stay allowed.
  - **Re-run `/lua-doctor` in existing projects.** Its Step 5 unions the template into `.claude/settings.json`; until then a project merged under 1.6.0 has none of the rows above, so `lua push device` and `lua logs --ci export` still ride the old allow rules. `/lua-devices` and `/lua-push` Grep for the `lua push device` row and stop, pointing at `/lua-doctor`, when it is missing.
- **`block-device-secret` details.**
  - An `--out` target under `/dev/` or `/proc/` (`/dev/stdout`, `/dev/fd/1`, `/dev/tty`) does not count, because it writes the secret back to the terminal.
  - Headless (`LUA_PLUGIN_HEADLESS=1`), its message names no slash command; `headless.test.mjs` covers it.

### Stale against lua-cli 3.44.0, fixed

- **Devices were routed through an agent-version promote.** `/lua-deploy`, the deploy pilot, `cli-reference.md` §5 and `primitives.md` §9 sent `device` / `device-trigger` through `lua version create` → `lua version promote`. Devices are not part of agent versions, so that path shipped nothing. `/lua-deploy` no longer offers them and points at `/lua-devices`, and the knowledge files carry the real paths.
- **Persona.** 3.44.0 `lua push agent` stages the persona (`Persona vN staged — NOT activated`), and `lua version promote` re-points it to the version's pin.
  - The pilot now makes it live with `LUA_DEPLOY_CONFIRMED=1 lua deploy persona --ci --set-version <n> --force` on an unversioned agent.
  - On a versioned agent it uses `lua version create --persona-version <n>` → promote, and aborts if the server cannot pin.
  - Stage-all promotes carry `--persona-version` when a persona was staged.
  - Below 3.44.0 the old behaviour, live on push, is kept and labelled.
- **`lua push all` and workflows.** It activated workflows only on 3.36.0–3.43.x. 3.44.0 stages them again (PRO-2158). `/lua-push`, `/lua-deploy`, the pilot and `cli-reference.md` now say which version does what, and that stage-all makes every `defineDevice` live.
- **Exit codes.**
  - `lua push all` and `lua deploy all` exit 1 on a failed item from 3.44.0; a skip still exits 0.
  - A throwing `lua test` exits non-zero from 3.44.0.
  - Updated in `/lua-push`, `/lua-deploy`, `/lua-test`, the pilot, the skill-builder and `primitives.md` #32. Output scanning stays on every version.
- **`lua devices` facts.**
  - `cli-reference.md` §1/§4 said `lua devices test` needs only `--device-name` to avoid a prompt. On 3.44 it always prompts for the command.
  - The skill-builder told the user to run an interactive `lua devices test`. It now hands off to `/lua-devices`.
  - `lint-knowledge-commands` knows `credential`.
  - `lint-cli-flags` denies the non-existent `lua device-triggers`, and its `lua deploy device` reason no longer says "promote an agent version".
- **Integrations.** From 3.44.0 `--hide-sensitive` defaults to `false`, so `/lua-integrations` now prints `--hide-sensitive true`. `--interval` takes 1–2880 minutes and defaults to 1.
- **`lua drains`.** 3.44.0 adds six destination types (`splunk loki axiom newrelic sumologic s3`) and `confirm` / `replay`. `/lua-drains` no longer claims "exactly eleven" verbs and hands the new types to the CLI's help.
- **`lua evals`** has verbs from 3.44.0 (`push list run show cancel`); only bare `lua evals` or `lua evals open` still opens a browser.
- `lua logs` gains `--channel`, `--execution-id`, `--run-id` and `export`. `lua deploy <type>` under `--ci` needs both `--set-version` and `--force` (exit 2). Both are noted in `cli-reference.md`.

### Docs and release

- The architect reads `devices.md` and offers `/lua-devices setup`; `decision-trees.md` routes hardware to both declaration styles.
- Updated: `SECURITY.md` (two new contract rows, the gate list), both READMEs (22 slash commands, 11 hooks, 7 knowledge files), and the User Guide (the slash, the hook, the knowledge file, the `ask` list).
- Bump 1.6.0 → 1.7.0 everywhere `lint-release-version` checks, plus both lockfiles. `dist/server.js` is rebuilt.

## 1.6.0 — 2026-09-26

**Headless hardening and a standalone MCP server (EM-WS8).** Three findings from the Lua Job-tier audit, where the plugin runs unattended inside `claude -p`:
- the `lua-platform` MCP server could not start without an `npm ci` nobody runs;
- the `confirm-deploy` parser was a start-anchored regex with five known bypasses;
- the hooks steered an unattended model into interactive flows that cannot complete.

The lua-cli pin is unchanged (3.38.0).

### `lua-platform` runs with no `node_modules`

- `mcp/lua-platform/scripts/bundle.mjs` no longer marks `@modelcontextprotocol/sdk` external. `dist/server.js` now inlines every npm dependency from the committed lockfile: 106 KB → 529 KB, against a 5 MB budget. The build also writes `dist/THIRD_PARTY_NOTICES.txt`, generated from the esbuild metafile: every bundled package (`@modelcontextprotocol/sdk`, `zod`, both MIT) with its version and full licence text. Any `/*! */` legal comments are kept at the end of the bundle.
  - Before this, a marketplace install, or the plugin baked into an image, died with `ERR_MODULE_NOT_FOUND`, which Claude Code reports as `lua-platform CONNECTION_CLOSED`. The plugin ships no `node_modules`, and `.mcp.json` launches `dist/server.js` directly.
  - A `createRequire` banner gives the ESM bundle a real `require` for any CommonJS dependency.
- New `tests/standalone-bundle.test.mjs`:
  - copies the bundle into an empty temp directory, asserting no `node_modules` exists anywhere above it;
  - spawns it with `NODE_PATH` removed and runs `initialize` → `tools/list` over stdio;
  - asserts the five tools, and that `serverInfo.version` equals `package.json`, which catches a version bump that forgot to rebuild `dist/`.
  - Against the 1.5.0 bundle it fails with `ERR_MODULE_NOT_FOUND`, as intended.

### `confirm-deploy`: the parser reads the whole command

`lib/tokenizer.mjs` used to test one regex anchored at the start of the string. These all ran a production verb straight past it:
- `cd x && lua deploy …`
- `true; lua version promote 3`
- `FOO=1 lua deploy all`
- `/usr/local/bin/lua deploy all`
- `npx lua deploy all`

It now lexes the command the way a POSIX shell does (quotes, escapes, `&& || ; | |& &`, newlines, `( )` and `{ }` groups, redirections, heredocs) and checks **every simple command**:

- **The binary is found at any word position, by basename.** That covers:
  - `./node_modules/.bin/lua`, `C:/…/npm/lua.cmd`, and `"lua"` or `l\ua` spellings;
  - env-assignment prefixes, and the `sudo` / `env` / `command` / `exec` / `timeout N` wrappers;
  - launchers: `npx lua`, `npx lua-cli`, `npx -y lua-cli@3.38.0`, `pnpm exec lua`, `pnpm dlx lua-cli`, `yarn lua`, `npm exec -- lua`, `bunx lua-cli`;
  - `node [opts] …/lua-cli/dist/index.js` and a directly executed `…/lua-cli/dist/index.js`.
  - A bare `lua-cli` at the head is still unclassified, as in 1.5.0: it is not an installed binary.
- **Options between the binary and the verb are skipped**, both as boolean flags and as `--flag value` pairs. `lua --ci deploy`, `lua workflows -v 3 deploy x`.
- **Substitutions are parsed recursively.** That covers `$( )`, backticks and `<( )`, including inside double quotes.
- **Strings run by another shell are parsed too.** That covers `bash -c` / `sh -lc` / `eval` / `ssh host "…"` / `watch` / `npx -c`, `… | sh`, heredocs and here-strings fed to a shell, and `alias` / `trap` bodies.
  - Inline interpreter code (`node -e`, `python3 -c`, `perl -e`) is searched as text.
- **A shell variable in the binary or verb position is blocked**, because it cannot be resolved: `L=lua; $L deploy all`, `lua $VERB all`, `… | xargs lua`. The label is `lua <unresolved command>`.
- **Input the lexer cannot close** (an unterminated quote or substitution) falls back to an unanchored textual search, reported as unprefixed.
- **Alias gaps closed**, from lua-cli `aliases.ts`:
  - `marketplace.noun` maps `templates`, `agent-template` and `agent-templates` to `template`;
  - `normalizeArg` lower-cases action words, so `lua workflows DEPLOY x` is live. Matching is now case-insensitive.
- **`LUA_DEPLOY_CONFIRMED=1` counts only in its canonical shape.** It must be the first word of the very simple command that runs the verb (optionally after `env`), with the binary spelled bare, outside any pipe, group, substitution or wrapper string.
  - Each verb in a chain needs its own prefix, and one unprefixed verb blocks the whole command.
  - Blocked: `export LUA_DEPLOY_CONFIRMED=1; lua deploy all`, `LUA_DEPLOY_CONFIRMED=1 true && lua deploy all`, `LUA_DEPLOY_CONFIRMED=1 npx lua deploy all`, `FOO=1 LUA_DEPLOY_CONFIRMED=1 lua deploy all`.
  - Allowed: `cd agent && LUA_DEPLOY_CONFIRMED=1 lua deploy skill …`, and redirections such as `> deploy.log 2>&1`.
  - Every form `/lua-deploy`, the deploy pilot and `/lua-template` emit is unchanged and still allowed.
- **Text that only *mentions* a verb stays unclassified**: `git commit -m "lua deploy all"`, `grep -r "lua deploy" .`, `lua chat … -m "please lua deploy all"`, and a heredoc written to a file.
- **Fails closed, and decides inside the hook timeout.** A PreToolUse hook that throws or runs past its 10 s timeout fails *open*. The independent review reproduced exactly that against a draft, with 24 KB inputs. So:
  - Everything is linear.
    - The textual fallback is a token scan that reuses the parser's argument matcher, not a set of regexes.
    - Two regex drafts backtracked: one exponentially (28 options ≈ 200 s), one quadratically (`lua/` × 6000 ≈ 10 s).
  - A command over **32 KB** (`MAX_COMMAND_LENGTH`) is not parsed.
  - A classification has a **1.5 s budget** (`TIME_BUDGET_MS`).
  - An over-length command, a spent budget, or an internal error **blocks** the command if it mentions a lua binary (`DEPLOY_DENIED_UNCLASSIFIABLE`, `lua <unclassifiable command>`), and passes it otherwise.
  - New `test/hooks/confirm-deploy.timeout.test.mjs` spawns the real hook on adversarial inputs up to 100 KB, including the review's reproductions and inputs just under the cap. It asserts a decision in under 2 s.
  - The review's performance probe and a 3,000-string shell fuzz run as unit tests.
- **Command position only.** The binary is recognised as the command a shell would run, not at any word position.
  - Recognised: the first word after assignments, and the command a wrapper, launcher or shell keyword runs, including `find … -exec lua` and `if/then/do/coproc`.
  - `cp -r lua deploy`, `ls lua deploy` and `echo lua deploy all` no longer block.
  - A pipeline feeding a shell (`echo lua deploy all | sh`) is still searched.
- **Computed words (review finding 2).** An unquoted glob (`/usr/local/bin/lu? deploy`) or brace expansion (`{lua,} deploy`, `lua de{ploy,} all`) is a runtime-computed word, like `$VAR`. `lua${IFS}deploy${IFS}all` is split at its expansions. A computed binary with a computed verb (`$(printf lua) $(printf deploy) all`, `L=lua; V=deploy; $L $V all`) is blocked when the command mentions lua anywhere. Unicode spaces count as separators.
- **More strings that run as code (review finding 3):**
  - `env -S` / `--split-string`;
  - awk `system(…)`, `print … | "cmd"` and `"cmd" | getline`;
  - `osascript -e`, and editor `-c '!…'` / `+cmd`;
  - GNU sed's `e` command and `s///e`;
  - `git -c alias.x='!…'`;
  - `tmux` / `screen`, `docker exec c sh -c` (a shell name counts at any position), and `bash < <(…)` / `source <(…)`;
  - `$(…)` inside an unquoted heredoc;
  - a heredoc written to a script that the same command then runs (`cat > x.sh <<EOF … EOF; sh x.sh`).
- **Heredocs inside `$(…)` are text (review finding 4).** `findClose` skips heredoc bodies and comments, so Claude Code's own `git commit -m "$(cat <<'EOF' … it's … EOF)"` and `gh pr create --body "$(cat <<'EOF' … EOF)"` pass.
- `classifyProductionCommand` keeps its `{ label, slash, prefixed }` shape, and `PRODUCTION_COMMANDS` keeps `label` / `slash` / `re`, now with a `seq` token table. `lex()` and `UNRESOLVED_LABEL` are new exports.
- The `DEPLOY_DENIED_BARE` text now explains where the prefix counts.
- New `test/lib/tokenizer-hardening.test.mjs`, 319 cases:
  - every audit bypass and its neighbours;
  - the independent review's probe sets, verbatim plus a few neighbours: 74 bypasses, 33 interactive commands that must pass, and 23 performance shapes;
  - the prefix rule in both directions;
  - false-positive guards;
  - the fail-closed fallbacks;
  - the lexer.
- The spawned `confirm-deploy` integration test gains the chain cases, and the new spawned timeout test covers inputs up to 100 KB.

This is still a belt, not a sandbox. A command assembled at runtime (`base64 -d | sh`, a script file, an npm script, a raw HTTP call) is out of any static classifier's reach. `SECURITY.md` now says so, and names the Lua-API proxy as the boundary for unattended runs.

### Headless mode: `LUA_PLUGIN_HEADLESS=1`

New `lib/headless.mjs`. With `LUA_PLUGIN_HEADLESS=1` (or `true` / `yes` / `on`):

- **`check-lua-auth`**: every failure (exit 9, exit 11, other, timeout) becomes one neutral note. Authentication could not be confirmed; behind a Lua-API proxy that often means only that the probe route (`GET /agents/self-serve/models`) is refused; carry on. The note never says "run /lua-auth", which led the model into an `AskUserQuestion` flow that cannot complete in `-p` mode.
- **`check-lua-version` and `detect-project`**: the same findings, with no `/lua-doctor`, `/lua-update` or `npm i -g` instruction.
- **`confirm-deploy`**: the `LUA_DEPLOY_CONFIRMED=1` prefix is **void**, and every production verb is blocked with `DEPLOY_DENIED_HEADLESS`. The prefix means a person confirmed; headless, the model would be confirming to itself. `block-auto-deploy` loses its slash pointer as well.
- **`post-deploy-smoke`**: never sends its production `lua chat` ping.
- **`lib/hook-runtime.mjs`**: the too-old-Node message drops "re-run /lua-doctor".
- Interactive behaviour and text are unchanged. New `test/hooks/headless.test.mjs` asserts:
  - no headless message matches `/lua-…`;
  - nothing blocked interactively is allowed headless;
  - a spawned headless `confirm-deploy` exits 2 on a prefixed deploy.

### Docs

- New **`docs/JOB_TIER.md`, "Running in the Lua Job tier"**. It covers:
  - what headless mode changes;
  - `--strict-mcp-config` dropping plugin MCP servers, so pass `lua-docs` (http) and `lua-platform` (stdio) through `--mcp-config`;
  - the denied `Agent` tool, so read `agents/lua-skill-builder.md`, `lua-debug.md` and `lua-qa.md` inline as playbooks;
  - which slashes work with full arguments and which need `AskUserQuestion`;
  - the proxy as the boundary, with suggested inline deny rows because allow rules do nothing under `bypassPermissions`;
  - allowing `GET /agents/self-serve/models` rather than disabling hooks;
  - `LUA_TELEMETRY=false`, and environment scrubbing.
- Also updated: `SECURITY.md` (the gate row, the MCP bundle, the headless row), both READMEs, and the MCP README's build section.
- Bump 1.5.0 → 1.6.0 everywhere `lint-release-version` checks, plus both lockfiles. `dist/server.js` is rebuilt.

## 1.5.0 — 2026-09-22

**Log drains, and a `lua logs` that reads a window instead of a page.** Two shipped CLI surfaces reach the plugin: the whole `lua drains` command — the rules that copy an organization's agent log records to a destination the customer owns — and the `lua logs` read window `--since` / `--until` / `--environment` / `--follow`, with all **18** log sources finally reachable through `--type`. Everything below was read from lua-core-services `main`: `packages/lua-cli/src/cli/command-definitions.ts` (the `drains` and `logs` declarations), `src/commands/drains.ts`, `src/commands/drains.mutations.ts`, `src/commands/logs.ts`, `src/api/drains.api.service.ts`, `src/utils/aliases.ts` (`drains.action`, `logs.type`), `@lua/shared-types` `log-drain.types.ts` / `vm-execution-log.types.ts` and `@lua/shared-observability` `drain-scrubber.ts` — never from the public docs, which agree with all of it and are cited only as a destination for the user. [PRO-1896]

**Version.** lua-cli **3.38.0** carries all of it and nothing below it does: `lua drains` exits 1 as an unknown command, and the four new `lua logs` options exit 1 as unknown options. `PINNED_MIN_LUA_CLI` moves 3.37.0 → 3.38.0, and unlike the last two bumps this one adds real **command surface**, so every addition is marked "⏳ lua-cli 3.38.0 or later" in the text that emits it.

### `/lua-drains` (new)

- `commands/lua-drains.md` covers all eleven verbs — `list`, `status`, `deliveries`, `create`, `update`, `delete`, `test`, `verify`, `pause`, `resume`, `rotate-secret` — with the plugin's single-permission pattern: one `AskUserQuestion`, then the Bash prompt (the `ask` tier) as the single confirmation for a mutation, and no `AskUserQuestion` on top of it.
- **Secret handling is the point of the file.** The HMAC signing secret is never an input: the platform mints it and the CLI prints it once (at `create`, and at a `rotate-secret` without `--finalize`), so the slash never copies it into a file, an env var, a commit or its own reply. A header VALUE never reaches a command line — `--header <NAME>` prompts hidden and therefore cannot work under `--ci`; the CI form is `--header-from-env <NAME>=<ENV_VAR>`, and an unset variable is exit 2 naming the *variable*. For a vendor preset (`--header DD-API-KEY`, `--header Authorization` as `Bearer <token>`) the slash stops at the secret and hands the user the exact line to run in their own terminal.
- **The JSON contract**: `--json` on **stdout** (`lua drains create --json | jq -r '.secret'` has to work), the verification instructions and the content acknowledgement on **stderr** (`emitAside`), a typed envelope rather than the `✖` line for a refusal that escapes a verb. The per-verb payloads are tabulated.
- `--include-content` is run **without** `--yes` first: the CLI prints `CONTENT_WARNING_TEXT` and `CONTENT_ACKNOWLEDGEMENT_TEXT` and exits non-zero having created nothing, the slash quotes both verbatim, and the user's approval of the re-run *is* the acknowledgement.
- ⚠ `lua drains status` exits **2** both for a usage error and for "some drain is `failing`" — decide from `drains[].state` in `--json`, never from the exit code. `test` (30 s) and `verify` (60 s) are 202-then-poll: `pending: true` with exit 1 means *not yet*, not *failed*.

### `lib/knowledge/log-drains.md` (new, the sixth knowledge file)

What a drain is (an **organization** resource — `--org`, else `lua.skill.yaml`, else a credential that reaches exactly one org) · the eleven verbs and their aliases · the six states (`pending_verification healthy degraded failing paused disabled`) and the transitions that surprise people (a resume lands in `degraded`, an endpoint change returns to `pending_verification`, 24 h failing auto-pauses) · the selectors, including the 19 selectable sources (the 18 `AGENT_LOG_SOURCES` plus `execution`) and the two content ones · the **verification handshake** (only `http` echoes `X-Lua-Verify`, with the `/.well-known/lua-drain-verify` fallback; `otlp`/`datadog`/`betterstack` accept any 2xx test post; `token_not_echoed` is the common failure and the phrase to search for; 5 attempts per drain per hour) · the four presets and what each does with `--endpoint` / `--site` / `--format` · delivery guarantees, the retry/terminal status split (OTLP is the one place a `500` is terminal), the 6-hour horizon and the **`Retry-After`** contract — honoured exactly, clamped at an hour, and the drain *routes* answer `429 DRAIN_RATE_LIMITED` with a bare `Retry-After` and no `X-RateLimit-*` headers · the quota ladder (80% notify → 100% drop `debug` → 125% drop `info` → 150% pause with reason `quota`; `warn` and `error` never go first) · the **scrubber**, its built-in rule classes and the `[redacted:builtin]` / `[redacted:lua-token]` / `[redacted:vendor-key]` / `[redacted:org:<rule-id>]` markers — with the warning that scrubbing only catches shapes it recognises · **`logs:read` vs `logs:manage`**, the second being *sensitive* (a `logs:*` wildcard does not satisfy it) and the deprecation window on the old read scopes.

### `--since` / `--follow` everywhere a window was being reconstructed

- `commands/lua-logs.md`: the full 18-source `--type` list (on 3.37.0 and older the alias table was hand-listed and `trigger`, `model-resolver`, `workflow-step`, `workflow-script`, `workflow` were exit 2, reachable only through the `tail_logs` MCP tool — 3.38.0 derives `logs.type` from `AGENT_LOG_SOURCES`), the read window, and `--follow`'s real semantics: it POLLS (no SSE route), refuses `--page`, advances on the newest timestamp it printed with id de-duplication, and under `--json` emits one `{ logs, nextCursor, pagination }` envelope per poll that produced rows.
- `agents/lua-debug.md` gains step **2b** and the **"watch a promote"** recipe — `lua logs --ci --type all --since <the instant the promote returned> --follow --json`, selecting `subType` `error`/`warn` client-side — plus a drain-triage entry (`status` → `deliveries` → `test` → `verify`) routing the fix to `/lua-drains`.
- `hooks/post-deploy-smoke.mjs` — the other half of the ticket's Context sentence. It pulled a 20-row page and filtered it against **this machine's** clock; it now asks the route for the window with `--since 1m`, which the SERVER resolves, and trusts it. A lua-cli older than 3.38.0 exits 1 on the unknown option, so one fallback to the pre-3.38.0 shape (page + local clock) keeps the check working instead of silently reporting nothing — the pin only warns, so those sessions are still in the field. `--environment production` is deliberately **not** passed: the step-1 ping goes through `lua chat`, whose rows the A1 call sites may stamp `sandbox`, and a smoke check that hid its own ping's errors would be worse than a slightly wider scan. Four new tests cover both paths.
- `agents/lua-qa.md` records `T0` before the first turn and scans with `--since <T0> --environment <target>` instead of pulling 100 rows and filtering by timestamp; `--follow` is called out as wrong for an unattended suite.
- ⚠ **`lua logs` has no severity flag.** `--min-severity` is a log-*drain* selector; severity on a log read is filtered client-side on `subType`. `scripts/lint-cli-flags.mjs` now denies `lua logs --min-severity` so the confusion cannot ship.
- ⚠ **A log entry now HAS an environment field.** The plugin said "there is no `environment` field" in `lua-logs.md`, `lua-qa.md` and `cli-reference.md`; `AgentLogMetadata` gained `orgId`, `environment`, `agentVersion`, `executionId`, `executionSeq`, `traceparent`, `truncated` / `droppedLines`. It is optional and additive, and a row without it reads as **`production`** — on the drain matcher and under `--environment` alike — so its absence never means sandbox. `metadata.channel === 'dev'` is still CLI traffic in *either* environment and is still not an environment marker.

### Plugin machinery

- `lib/permissions-template.json`: allow `lua drains list|status|deliveries|test`; ask `lua drains create|update|delete|verify|pause|resume|rotate-secret`. They are **not** added to `lib/tokenizer.mjs`: nothing a drain verb does changes what runs in production, and `LUA_DEPLOY_CONFIRMED=1` (“the user confirmed a deploy”) would be the wrong sentence — `confirm-deploy` would send the user to `/lua-deploy` for a log-shipping change. The per-verb spelling is deliberate: a blanket `Bash(lua drains *)` would either prompt for a read or admit `rotate-secret`. `test/lib/permissions-mirror.test.mjs` pins every one of the eleven.
- `scripts/lint-knowledge-commands.mjs`: the eleven `drains.action` verbs join the action table. `scripts/lint-cli-flags.mjs`: `lua logs --follow` is **removed** from the denylist — it was denied because it did not exist, and PRO-1838 shipped it; the entry is deleted rather than inverted, which is the mistake that made the plugin emit `lua sync --accept` for months. Two new entries take its place (`lua logs --min-severity`, `lua drains update --type`).
- Bump 1.4.0 → 1.5.0 everywhere; `mcp/lua-platform/dist/server.js` rebuilt; `PINNED_MIN_LUA_CLI` 3.37.0 → 3.38.0 (`hooks/check-lua-version.mjs`, both READMEs, the user guide). `scripts/lint-pinned-version.mjs` compares the pin with npm's `latest` and is therefore **red by design until lua-cli 3.38.0 is published** — the same window 1.4.0 sat in before 3.37.0 shipped; it was not weakened.

### Unchanged on purpose

- No gate behaviour changes: `hooks/hooks.json`, `confirm-deploy` and `lib/tokenizer.mjs` are untouched, because a log drain is organization configuration and not a production verb. `post-deploy-smoke` changed only in HOW it reads the window — same trigger set (`SMOKE_LABELS`), same warning, same non-blocking behaviour.
- The `tail_logs` MCP tool is unchanged and has no window parameter; it stays documented as the fallback when the installed CLI is older than 3.38.0.

## 1.4.0 — 2026-09-20

**What a workflow run costs, and why.** The plugin described a Job-tier attempt as a flat 4 credits and every run budget in "credits". Both are wrong for a priced run: a Job step is billed per model **REPLY** — one credit per reply on a legacy plan, **actions** (the call's price band × the resolved model's multiplier, cached prompt tokens at the fraction the provider charges) on a seat plan — and a coding turn makes dozens of replies in ONE attempt. Read from lua-core-services `main` at `ebcf6689c` (the lua-cli 3.37.0 release, `#3095`; the billing train `#3094`) — the CLI renderers in `src/commands/workflows.ts`, the wire shapes in `src/interfaces/workflows.ts`, the deploy advisory in lua-api's developer workflow service, the Job model legs and their labels in shared-types, the cache weighting in lua-core's Job rate module — never from the public docs.

**Version.** lua-cli **3.37.0** adds **no command and no option**: its only `src/cli/command-definitions.ts` change is the `--credits` help string, so every shape the plugin emits runs unchanged on 3.36.0 and only prints less. `PINNED_MIN_LUA_CLI` moves 3.36.0 → 3.37.0 because the plugin's agents now READ output that only 3.37.0 prints. The existing "⏳ 3.36.0 or later" markers are untouched; new material is marked "⏳ 3.37.0".

### The billing rule (true on every CLI — not gated on 3.37.0)

- `workflows.md` §4 — the flat rule ("an inline agent step is 1 credit, a Job-tier attempt is 4, tokens never metered") is now scoped to a run the platform is still metering flat, which is exactly what `lua workflows status` still prints for such a run, and the **priced** legacy and seat rules stand beside it. Budget a Job workflow from model replies, not steps.
- `workflows.md` §4 — **which model a Job step runs on is not the agent's model**: the step's own `model`, failing that the platform's Job default, failing that the organization's. Every reply is billed at that model's multiplier, so pinning `model` on a Job step is a cost decision. Mirrored in `decision-trees.md` ("Which model?"), `primitives.md` §11 and gotcha 35, `agents/lua-architect.md` (decision 6), `agents/lua-skill-builder.md` and `agents/lua-qa.md` (an unpinned Job step is now a QA finding).
- `lua workflows raise-budget <runId> --credits <n>` — the **flag keeps its name on both plans**, but `<n>` is a cap in the run's own unit (actions on a seat plan). Corrected in `workflows.md` §4 and §7, `primitives.md` §12, `commands/lua-workflow.md`, `commands/lua-status.md`, `agents/lua-debug.md` and the user guide; `decision-trees.md`'s "credit budget" is now "run budget (credits, or actions on a seat plan)". The consent ladder's own "≤ 20 credits" is a different quantity and is deliberately unchanged.

### The lua-cli 3.37.0 read-outs (⏳, and printed only when the server projects them)

- `workflows.md` §2 gains **"Reading what a run cost"**: the engine-aware `Budget:` sentence and `finished past the cap`; the run-level `Tokens:` line; the `Uncached` / `Cached` / `Output` step columns (`Cached` folds reads and writes for width; `—`, never `0`, for a step nobody reported); the `⚙` Job-model line naming the model, the multiplier and the leg that chose it; and the reminder that these are **signals, not charges** and must never be summed — a cache read is a subset of the uncached input figure. A missing line means "not projected", not a defect.
- `lua workflows logs` now renders `step.job_model_resolved` and the three budget events (`run.budget_parked`, `run.budget_raised`, `run.budget_exceeded`), which below 3.37.0 it did not print at all; the unit inside them is the gate's own word and is quoted verbatim (`workflows.md` §2, `commands/lua-logs.md`, `commands/lua-workflow.md`).
- `lua workflows deploy` prints a `job-model-default` **advisory** (`  ⚠ <message>`) for a Job step that names no `model` — advisory only, the deploy still succeeds, like the older `job-tier-not-enabled` (`workflows.md` §4 and §8, `cli-reference.md` §4, `commands/lua-deploy.md`, `agents/lua-deploy-pilot.md`, `decision-trees.md`).
- `raise-budget` names the unit it raised, and a seat run parked before its first priced call no longer reads the legacy sentence.

### Unchanged on purpose

- No new verb, flag, permission rule or hook behaviour: `lib/permissions-template.json`, `hooks/hooks.json`, `confirm-deploy`, `tokenizer`, `scripts/lint-knowledge-commands.mjs` and `scripts/lint-cli-flags.mjs` all hold, because 3.37.0 adds no command surface.
- `budget.unit`, `budget.reserved` and `usage.engine` are **not** new in 3.37.0 — 3.36.0 already sent them; `reserved` still has no human line and is `--json` only.

### Housekeeping

- Bump 1.3.0 → 1.4.0 everywhere; `mcp/lua-platform/dist/server.js` rebuilt; `PINNED_MIN_LUA_CLI` 3.36.0 → 3.37.0 (`hooks/check-lua-version.mjs`, `/lua-init`, `/lua-update`, `/lua-doctor`, both READMEs and the user guide). `scripts/lint-pinned-version.mjs` compares the pin with npm's `latest` and is therefore **red by design until lua-cli 3.37.0 is published**; it was not weakened.

## 1.3.0 — 2026-09-18

Two shipped platform features reach the knowledge base, the slash commands and the subagents: **per-step model classes** for workflows and the **workflow autonomy envelope** (pre-consented starts). Every claim was read from lua-core-services — lua-cli `main` at `12cefb7ec` (WMC-E7 `#2969`, hotfixes H7 `#3053` and H8 `#3051`, the stage-all fix `#3024`) and `feat/workflow-autonomy` at `378403322` (WMC-A1…A7) — never from the public docs. **Version**: lua-cli 3.36.0 — cut from those two refs and published 2026-09-18 — carries all of it and nothing below it does (3.35.0, tag `8d65d1ba8`, has none of the verbs), so every addition is marked "⏳ requires lua-cli 3.36.0 or later" and `PINNED_MIN_LUA_CLI` moves 3.33.0 → 3.36.0 (the session hook now also names `npm i -g lua-cli@latest`). That pin is the only hook change (no hook reads a `lua workflows` exit code); the permission template gains the new verbs.

### Per-step model classes (`workflows.md` §2, §7–§9; `cli-reference.md` §1, §4–§5; `decision-trees.md`; `primitives.md` §11, §14; `commands/lua-workflow.md`, `lua-push.md`, `lua-status.md`, `lua-logs.md`, `lua-deploy.md`; every subagent)

- `agentStep` gains `taskClass` (`classify extract transform draft research reason code judge`), `model: 'class/fast|balanced|strong'`, `requires` (`vision structured largeContext codeExecution`), `modelReason` (≤ 160) and `effort` (`low medium high`) — `src/types/workflow.ts` `AgentStepOptions`; the default task-class map (classify/extract/transform → fast, draft/research/judge → balanced, reason/code → strong) is `@lua/shared-types` `WORKFLOW_DEFAULT_TASK_CLASS_MAP`.
- `effort` is **recorded, estimated and not applied**: a plain push keeps `luaWorkflow: 1`; only `lua push workflow --apply-effort` (`push-helpers.ts` `applyEffortMarker`, `WORKFLOW_EFFORT_MARKER = 2`; `lua push all --apply-effort` stamps every workflow) or a new compose with assignment on moves it.
- Push-time refusals: locally, before any POST, `model-class-unknown` / `task-class-unknown` / `model-trait-unknown` / `requires-invalid` / `effort-unknown` / `model-reason-invalid|-too-long` (`src/interfaces/workflow-model-classes.ts` `validateGraphModelMembers`, `workflow.handler.ts` `workflowModelMemberError`); server-side `task-class-without-model` (`@lua/workflow-graph` `validate.ts` `checkTaskClass`, static definitions only — `lua compile` calls `validateGraph` without `static`, so compile passes it) and `model-class-resolution-off` (with the CLI's hint, `push-helpers.ts`).
- `lua models list --workflows [--json]` — `Class · Model · Best for · Speed · Cost · Efforts · Notes`, footnotes for `awaiting confirmation` / `own key` / `rate not calibrated` (`src/commands/models-workflow-view.ts`, `models.ts`).
- `lua workflows policy models get|set` with `--compose on|off --max-class fast|balanced|strong --consent-actions <n≥1> --allow <codes> --class-fast|--class-balanced|--class-strong <codes> --class-map <task>=<class> --pins class-only|allowed --fallback same-class|same-provider` (`commands/workflows.ts` `buildModelsPolicyPatch`, `policyCore`; `command-definitions.ts`); `lua workflows clear-gate <runId> --kind model_policy` (alias `ungate`; `clearGateCore`) for the `model_policy` park that `status` prints as `⏸️ Paused — a step's model request cannot be resolved…`; `lua workflows recompose <name>` (alias `recompile`; `recomposeCore`, lua-api `workflow-model-admin.service.ts`).
- `lua workflows start` prints the server-rendered consent card (`consentCardLines`) and exits 6 on a gated start; `status` prints the `🧠 By model` roll-up (`modelRollupBlock`, from `usage.byModel` or the step receipts); `status --steps --json` rows carry `taskClass` / `modelRequested` / `modelResolved` / `modelReason` / `effortApplied` / `modelFallback[]` (lua-api `workflow-projection.ts`); `lua workflows logs` shows `step.model_resolved` / `step.model_policy_warning` (`WORKFLOW_LOG_EVENT_PATTERN`, `modelEventDetail`). The `🤖 Agent steps` block of `lua workflows view` is **not** described: lua-api projects no `agentModels` on a version, so the CLI never prints it.
- ⚠ Forward-looking: lua-cli main `push.ts` (`#3024`, `af66332ee`) adds workflows to stage-all and **always activates** the pushed version — on lua-cli 3.36.0 `lua push all` is a workflow go-live. `cli-reference.md` §4/§5, `primitives.md` §14 (34), `/lua-push`, `/lua-deploy` and the deploy pilot say so; the hook gate is unchanged (open question in the audit report).

### Consent and the autonomy envelope (`workflows.md` §3; `decision-trees.md` "Will a workflow start without asking a person?"; `agents/lua-architect.md`, `lua-debug.md`; `commands/lua-workflow.md`, `lua-status.md`; `docs/USER_GUIDE.md`)

- The consent ladder (lua-core `compose/workflow-consent.service.ts` `decide()`): `auto | ask | refuse` on `maxAutoSteps` 15 · `maxAutoCredits` 20 · `maxAutoDurationSeconds` 3600 (`WORKFLOW_CONSENT_DEFAULTS`; ceilings 40 / 604 800), `refuse` when `askAboveThresholds: false`; the duration input is the expected wall since H7; it runs on the agent's compose, tool and batch legs only (`decide()` call sites), not on `lua workflows start` / REST / SDK starts; the gate is `{ kind: 'start-consent', approvalLinkId, since, expiresAt }` and a person clears it — `lua workflows approve` cannot (`docs/api/Workflows.md` on main).
- H7 (`#3053`): `lua workflows status --strict` exits **6** on a gated run (`exitCodeForRunStatus`; it exited 0); H8 (`#3051`): `status --steps` prints `⇅ <step>: approver escalated <from> → <to> — the initiator is excluded (maker-checker)` from `suspend.approverFallback` (`approverFallbackLine`).
- The envelope `autonomy { enabled, maxCredits, maxSteps, maxDurationSeconds, maxActions, maxRunsPerHour, forms }`: `enabled` absent ⇒ false; defaults 20 / 15 / 86 400 / the org's `models.consentActions` / 20 / `['graph','static']`; ceilings 40 / 604 800 / `caps.maxCreditsPerRun` / 200 (`LUA_WF_AUTONOMY_MAX_RUNS_PER_HOUR`) — `@lua/shared-types` `workflow-node-policy.ts`, `@lua/shared-schemas` `effectiveWorkflowAutonomy` (org narrowed by agent, clamped). The one flip — `ask` → `auto` when `enabled`, the form is admitted and every dimension fits — stamps `consent { approvedBy: 'system:policy', via: 'autonomy', envelope }` and audits `workflow.run.autonomy_applied`; `refuse` is never touched; goal and batch legs never flip (`workflow-tool-runtime.service.ts` `meter`); the hourly bucket `wf:org:<orgId>:autonomy:<agentId>` (`workflow-autonomy-rate-limit.service.ts`) turns an over-quota flip back into `ask`, never a refuse.
- `lua workflows policy autonomy get` (one `?effective=true` request: stored + effective blocks) and `set --enabled on|off --max-credits --max-steps --max-duration <seconds> --max-actions --max-runs-per-hour --forms graph,script,static --clear <keys>`; `--agent` is refused because no route writes a per-agent envelope (`autonomyPolicyCore`, `buildAutonomyPolicyPatch`, `src/interfaces/workflow-autonomy.ts`); `status` prints `Consent:  auto (policy) — ≤ 20 credits · 15 steps · 1 d` for a `via: 'autonomy'` stamp and nothing otherwise (`consentLine`, D28).
- The architect composes for starting without a question (inside the ladder or the envelope, short waits, graph/static form) and writes the exact `policy autonomy set` line for an admin when a wider envelope is needed.

### Plugin machinery

- `lib/permissions-template.json`: allow `lua workflows policy * get*`; ask `lua workflows policy * set*`, `clear-gate` / `ungate`, `recompose` / `recompile` (all confirm once through the Bash prompt like the other run-control verbs). `test/lib/permissions-mirror.test.mjs` pins them.
- `scripts/lint-knowledge-commands.mjs`: `policy`, `clear-gate`, `recompose` join the `workflows` action list (read against a lua-cli `main` checkout). `scripts/lint-cli-flags.mjs`: denies `policy autonomy set --max-duration-seconds` and `policy autonomy set --agent`.
- Bump 1.2.2 → 1.3.0 everywhere; `mcp/lua-platform/dist/server.js` rebuilt; `PINNED_MIN_LUA_CLI` 3.33.0 → 3.36.0 (`hooks/check-lua-version.mjs`, `test/hooks/check-lua-version.test.mjs`, `/lua-init`, `/lua-update`, `/lua-doctor`, the user guide and READMEs).

## 1.2.2 — 2026-09-13

Knowledge-only release: corrections validated against production by the system audit of 2026-09-13 (live probes on the E2E agents, re-verified in lua-core-services and lua-iac source), applied to the knowledge base, subagent prompts, slash commands, SECURITY notes and user guide. No hook, permission or MCP behaviour changed. Every line names its source.

### Jobs (`primitives.md` §6, §14; `agents/lua-skill-builder.md`)

- Dropped the "two retry algorithms" hedge. Production and staging pin `LUA_JOBS_INTAKE_MODE = "enqueue"` (lua-iac `services/lua-core/{prod,staging}/k8s/config-map.tf`), so code jobs retry on the queued path only: a fixed `backoffSeconds` wait (default 60, no jitter), `min(maxAttempts, 10)` attempts, zero retries without a finite `maxAttempts`, and `job.execution` on every deployed run (lua-core `job.service.ts` `run` → `enqueueJob`, `getHeavyRetryEligibility`, `scheduleHeavyRetry`; `lua-sandbox-runner` `executor-entry.ts`). The exponential path is reached only by the platform's own `agent`-kind jobs (`enqueueJob` routes them to `processJob`; `DEFAULT_AGENT_JOB_RETRY`).

### `user.send()` reach (`primitives.md` §12, §16; `decision-trees.md`)

- Email removed from the last-interaction reach list: the only channel-window writer is lua-whatsapp `upsertChannelWindow` (`utils/channel-window.util.ts`, called from its WhatsApp, Facebook, Instagram, MessageBird, SMS and Teams services); lua-email never writes one, so the `type === 'email'` branch of `channel.service.ts` `sendToLastInteraction` is unreachable. Use `Channels.email.send`.

### Workflows runtime (`primitives.md` §5, §12, §14; `workflows.md` §1, §6, §9; `commands/lua-workflow.md`; `decision-trees.md`)

- `Workflows.resume` / `signal` / `signalByKey` / `startBatch` / `setGoal` / `goals.*` **work in production** (live probe 2026-09-13 reached `RUN_NOT_FOUND` / `CORRELATION_KEY_NOT_FOUND` / `WORKFLOW_NOT_FOUND` / `[]`); the `resume_unavailable` / `signal_unavailable` / `not_implemented` codes in lua-core `workflow-sandbox-bridge.ts` guard an unbound optional provider. Only `raiseBudget` is 501 in both runtimes (`raiseBudget: notImplemented(...)`; lua-cli `workflow.api.service.ts` `unavailable('raiseBudget', 'R45')`).
- Deployed `Workflows.list` applies only `status` and an untyped `workflowId`; the typed `workflow` filter is ignored in production (`workflow-sandbox-bridge.ts` `list`).
- `concurrencyPolicy: 'forbid'` is not enforced on `lua workflows start`, the REST start route, `Workflows.start()` or a trigger's `{ startWorkflow }`: `WorkflowRunService.createRun` has no overlap check (lua-core `workflow-run.service.ts` header; two starts 2 s apart both ran). Only the schedule dispatcher (`workflow-schedule-dispatch.service.ts`), the compose-tool start and batch starts check it. Guidance no longer relies on `RUNS_IN_FLIGHT`; the trigger `skipped_overlap` row is described as never produced today.

### Deployed runtime vs typings (`primitives.md` §4, §12, §14; `decision-trees.md`; `integrations.md`; `agents/lua-architect.md`, `agents/lua-skill-builder.md`)

- `Data.create` / `Data.update` deployed never forward `index` in any form (`sandbox-runtime` `custom.data.api.service.ts` bodies are `{ data, searchText }`); an index can only be declared from a `lua test` run (lua-cli `custom.data.api.service.ts`). Added the seed-tool recipe.
- `Voice.createSession` re-validated as absent in every runtime, `lua test` included (`sandbox-runtime` `context.ts`; lua-cli `utils/sandbox.ts`).
- `LuaWebhook` Zod schemas are never applied: the bundler rewrites the constructor to an object literal (`compiler/bundler.ts`) and both `lua test` (`utils/sandbox.ts`) and lua-core (`execute.webhook.service.ts`) call `primitive.execute(event)` directly — a schema-violating body reached `execute` with HTTP 200 live. Guidance: `safeParse` in `execute`.
- `LuaWebhook.secret` must be a string literal / compile-time constant (`compiler/plugins/webhook.plugin.ts`: `env('X')` fails `lua compile`) and verifies Lua's own `x-lua-signature` (lua-core `webhook.service.ts`), so it blocks vendors that sign with their own scheme — leave it unset for them and verify their HMAC in a `defineTrigger` `verify` over `rawBody`.
- Deployed webhooks have no wall timeout: the direct path runs in-process with only the VM's synchronous-prefix `timeout` (`webhook.service.ts` → `execute.webhook.service.ts`; `sandbox-runtime` `runner.ts`); a 200 s handler completed after the ~90 s ingress 504, while tools on the remote runner are cut at 180 s (`execute-function.service.ts` `TOOL_TIMEOUT_MS`; lua-iac `LUA_SANDBOX_ROUTING_DEFAULT = "remote"`). Guidance: short, idempotent handlers; never rely on a server-side cut.
- Commerce: SDK `OrderStatus.FULFILLED` sends `fulfilled` (lua-cli `interfaces/orders.ts`; `order.api.service.ts` puts it in the path unmapped) while the platform stores, filters and charts `fullfilled` (`shared-schemas` `ecommerce-order.schema.ts`, lua-api `orders/base.controller.ts`, `chart.service.ts`) and never validates the status param; order routes answer 200 `success:false`, which the SDK rethrows as a generic error. Guidance added.

### Sandbox chat uploads the shell environment (`primitives.md` §12 `env(key)`, §14; `cli-reference.md` §4; `commands/lua-chat.md`, `commands/lua-test.md`, `commands/lua-env.md`; `agents/lua-qa.md`; `SECURITY.md`; `docs/USER_GUIDE.md`)

- 1.2.1 already said `lua chat -e sandbox` uploads `process.env` merged with `.env`; 1.2.2 adds what the live probe showed — the runtime never reads it (a sandbox turn's `env()` resolves from `subAgent.env`, lua-core `skill-eligibility.resolver.ts`), lua-api/lua-agents accept it unfiltered (`ValidationPipe whitelist:false`) and lua-agents caches it ~24 h with the sandbox version. Corrected the 1.2.1 claim that sandbox turns read the uploaded map. New guidance wherever sandbox chat is offered: never run it from a shell holding secrets you would not hand to the platform; prefer `env -i` / a clean shell; `lua test` uploads nothing. A platform ticket is open.

### `--ci` exit codes (`cli-reference.md` §4; `commands/lua-test.md`, `commands/lua-push.md`, `commands/lua-deploy.md`; `agents/lua-skill-builder.md`, `agents/lua-debug.md`, `agents/lua-deploy-pilot.md`; `primitives.md` §14)

- Raw prompts exiting 0 under `--ci` were already covered in 1.2.1 (`prompt-handler.ts` `safePrompt`; `test.ts` `promptToolSelection`) — unchanged.
- Added: `lua test skill|webhook|job|…` prints `✅ … execution successful!` and exits 0 when `execute` throws — `utils/sandbox.ts` returns `{ status: 'error', error }` and `test.ts` never checks it. The test slash, skill-builder and debug agents now treat `status: 'error'` as a failure (the debug agent previously said "exit 1 with a stack").
- Added: `lua push all` and `lua deploy all` exit 0 after per-item failures (`push.ts` `failedItems` → summary only; `deploy.ts` `No versions … skipping`, no exit code). The push slash and the deploy pilot now parse the output.

## 1.2.1 — 2026-09-12

Knowledge-only release: reconciles the plugin's knowledge base, subagent prompts and slash commands with facts the docs rewrite verified against lua-cli 3.33.0 source and the platform packages (lua-api, lua-agents, lua-core, sandbox-runtime, lua-sandbox-runner, shared-types, lua-whatsapp, lua-web). No hook, permission or MCP behaviour changed; one lint guard was added. Every line below names the source that supports it.

### Deploy semantics (`cli-reference.md` §4–5, `primitives.md` §13, `agents/lua-deploy-pilot.md`, `commands/lua-deploy.md`)

- `lua deploy webhook|job|preprocessor|postprocessor|trigger` and `lua workflows deploy` perform a server-side **scoped promote** (a new agent version scoped to that primitive is created and promoted); the `ScopedPromotePrimitiveType` union is exactly those six kinds (lua-agents `agent-version.service.ts`, lua-api `scoped-promote.util.ts`).
- `lua deploy skill` has **no scoped promote**: it only moves the skill's pointer. It is live at once even on a versioned agent, but the active agent version's snapshot keeps its old pin, and the next `lua version promote` (a rollback included) writes that pin back and silently reverts the deploy (`agent-version.service.ts` `applyAgentsDBWritesInTx`). The CLI's own info line claiming a scoped promote for every type is wrong for skill and persona (`src/commands/deploy.ts` ~228).
- The **persona is live on `lua push agent`** (and inside `lua push all`): the CLI's `POST …/persona/version` reaches lua-agents `createPersonaVersion` → `persistPersona(…, 'published')` → `updateAgentPersona`, which rewrites `subAgent.persona`; lua-core reads `subAgent.persona` directly (`prompt.service.ts`). `lua deploy persona <n>` re-points the served persona (`setAgentPersonaVersion`) — the rollback verb; `lua version promote` never changes the served persona (it only flips persona-version status flags and sets `activeAgentVersionId` + `model`). The plugin previously described the pushed persona as "not live".
- The deploy pilot now runs `lua version list --json --ci` first and, on a versioned agent, ships `skill` and `all` as push → `lua version create` → `lua version promote`; on an unversioned agent `lua deploy <type>` goes live directly; target `persona` is push-only, with `lua deploy persona --set-version <previous>` as its rollback.
- `lua workflows activate <name> -v <ver>` deploys that version (`src/commands/workflows.ts` ~343). `lua push all` never includes workflows (stage-all handler list, `push.ts` ~1196-1206).
- `--auto-deploy` is ignored by `lua push` and `lua push all` (`push.ts` ~543-554 clears the flag before stage-all — MCP servers included, despite the CLI's usage text); it goes live only on a **single-primitive** push (`mcp` activates, `agent` deploys the persona, every versioned type publishes the version). That is why the plugin keeps denying it in every form.

### `--ci` behaviour and exit codes (`cli-reference.md` §1, §4; `commands/lua-test.md`, `commands/lua-version.md`, `agents/lua-skill-builder.md`, `agents/lua-debug.md`)

- `lua devices test`, `lua governance`, `lua skills production`, `lua persona sandbox` use `safePrompt` and exit 1 with the standard refusal under `--ci` — they do not hang (`src/utils/prompt-handler.ts`; `devices.ts`, `governance.ts`, `skills.ts`, `persona.ts`).
- `lua version create` / `lua version delete` skip their prompts under `--ci`; `delete` proceeds unconfirmed even without `--force` (`version.ts` ~58-61, ~439-450).
- Raw `inquirer.prompt` call sites (bare `lua env`, `lua pull` without `--force`, `lua auth logout|key` without `--force`, `lua chat` without `-m`/`-e`, `lua test skill` without `--name`) bypass `--ci`: they block on a TTY and, with no TTY, print the menu and exit 0 having done nothing (`src/utils/cli.ts`). `lua test skill --ci` without `--name` compiles and resolves a credential, then exits 0 having tested nothing (`test.ts` ~334-363) — always pass `--name` and `--input`.
- `lua test --name x` without a type exits 2 (`CliError.usage`); `lua push --name x` without a type exits 1 (plain `Error`, `push.ts` ~562).

### Logs (`cli-reference.md` §4, `commands/lua-logs.md`, `agents/lua-qa.md`)

- `lua logs --type` accepts exactly `all skill job webhook preprocessor postprocessor mcp device device-trigger user_message agent_response agent_error runtime rag calls`; other platform sources (`trigger`, `model-resolver`, `workflow-step`, `workflow-script`, `workflow`) exit 2 and are reachable only through the `tail_logs` MCP tool (`src/utils/aliases.ts`, `src/commands/logs.ts`).
- Log metadata has no `environment` field (`shared-types` `vm-execution-log.types.ts`); `metadata.channel === 'dev'` marks CLI-sent turns in both environments (`src/api/chat.api.service.ts` posts `?channel=dev`); a throwing tool lands under `logSource: 'skill'` (lua-core `execute-function.service.ts`); `agent_error` is written only by the chat pipeline (`chat.service.ts`).

### Credentials (`cli-reference.md` §2, `commands/lua-auth.md`)

- Dropped "server-enforced `minimumCliVersion`": the only `minimumCliVersion` in the platform is advisory text in the unconditional `410 LEGACY_API_KEY_ISSUANCE_RETIRED` body of the retired legacy API-key issuance route (lua-auth `profile.controller.ts`); nothing compares CLI versions.

### Model fallback (`primitives.md` §2)

- Replaced "no automatic provider fallback" with the real chain: an unapproved model code is silently swapped for the platform default at resolve time (lua-core `models.ts` `modelFromString`), and an operator-side, off-by-default cross-model fallback chain exists for provider transients (`fallback-chain.ts` `planLegs`, `execute.model-resolver.service.ts`). The persona `base/voice/text` "no cross-fallback" and "first voice is the fallback" statements were re-verified (`shared-types` `persona-text.type.ts`, lua-core `livekit-bridge.service.ts` `pickVoiceForChannel`).

### Sandbox environment (`cli-reference.md` §4, `primitives.md` §12, `commands/lua-env.md`, `commands/lua-chat.md`)

- `lua env sandbox` writes `.env` only (no env API call); `lua chat -e sandbox` compiles locally and uploads `loadEnvironmentVariables()` — the whole `process.env` merged with `.env`, `.env` winning — as the env of every sandbox skill version it pushes (`src/services/sandbox.service.ts` ~232-238, `src/utils/sandbox.ts` ~154-172); `.env` is what `lua test` reads.

### Runtime lag between typings and the deployed runtime (`primitives.md` §3, §8, §12, §14)

- `Data.create` **and** `Data.update` with an options object → `400 searchText must be a string` in production (`sandbox-runtime` `custom.data.api.service.ts`); `Data.collections()` is not injected deployed; `Voice.createSession` is not injected deployed nor under `lua test`.
- `LuaMCPServerConfig` has no `description`; `lua compile` does not warn (it consumes the field), `tsc` rejects the object literal.
- `Workflows.raiseBudget` fails in both runtimes (`WORKFLOWS_API_UNAVAILABLE` locally, 501 `not_implemented` deployed) — use `lua workflows raise-budget`.
- `Integrations.passthrough` takes `data` (not `body`), returns `data`, has no `connectionId`; `IntegrationPassthroughError` is not exported — duck-type on `name`/`code`.
- `user.send(messages)` delivers to the last-interaction channel; it returns `true` or throws under `lua test` but **always `true`** when deployed (delivery failures are swallowed in `platform-http.ts` / `user.instance.ts`) — use `Channels.send` for a delivery result. The last-interaction dispatch (lua-whatsapp `channel.service.ts` `sendToLastInteraction`) reaches WhatsApp, Instagram, Messenger, Teams personal chats, MessageBird, SMS and email windows only; Slack, Front, iMessage, RCS and web/`pop` are a 400 the deployed code never sees.
- `Channels.send` returns `status: 'accepted'` or `'queued'` on the immediate result — `'sent'` is typed but never produced (lua-api `channel-send.service.ts`). `Channels.email.send` needs an email channel (the agent's, the user's email window, or the platform's global one) and a `text` / `html` / `richBody` body.
- `AI.generate` `output` is JSON-parsed, never schema-validated (lua-core `ai-generation.service.ts`); the typings' conformance promise is false.
- `Agents.invoke` under `lua test` drops `userId`, `model`, `timeoutMs` and returns blocked turns as `{ text, finishReason }`; deployed it forwards them all and throws `AgentInvocationError`.
- `Templates.whatsapp.send` `results[i]` is Meta's raw per-recipient body passed through, but only successes land in `results` (failures go to `errors`), so there is no index correspondence with `phoneNumbers`.
- `Lua.request.channel` is `'pop'` for the website widget (lua-web `lua-pop/src/api/chat.ts` sends `channel=pop`; the platform keeps it distinct from `web`; the `Channel` typing still spells `web`) — compare against both.

### Jobs (`primitives.md` §6)

- Two retry algorithms behind a server-side intake mode (lua-core `job.service.ts`): in-process exponential backoff with ≤ 25 % jitter and a 900 s cap, bounded by `maxAttempts`; queued fixed `backoffSeconds` with `min(maxAttempts, 10)` attempts (no finite `maxAttempts` ⇒ no app-level retries) and `job.execution` set only there (`lua-sandbox-runner` `executor-entry.ts`).

### Devices and triggers (`primitives.md` §5, §9; `cli-reference.md` §4)

- A group command addresses every registered device in the group; offline members fail with 404 and count as `failed` (lua-core `device-tool.service.ts`, lua-api `device.service.ts`). `trigger_result` is never emitted (only `trigger_ack`). The `defineDeviceTrigger` execute context is `{ device: { name }, trigger: { name, triggerId } }` at runtime while the type declares `{ agent, device }` — `trigger` is untyped and `agent` is never passed (`sandbox-runtime` `wrapper-templates.ts`, `src/types/skill.ts`). The platform trigger URL host is a server-side setting (lua-api `developer.trigger.service.ts`); device-triggers have no URL.

### Integrations (`integrations.md`, `commands/lua-integrations.md`, `scripts/lint-cli-flags.mjs`)

- The post-connect hint `lua triggers create --connection <id>` printed by `lua integrations connect` (`integrations.ts` ~1459) is a tombstone — `lua triggers` prints a redirect and creates nothing (`triggers.ts` ~76-86). The documented follow-up is `lua integrations webhooks create --connection <id> --object <o> --event <e> --hook-url <url>`; `--hook-url` is required for a non-interactive run (no default; the "wake my agent" value is `<LUA_API_URL>/webhook/unifiedto/data`, `integrations.ts` ~50, ~2959-2984). A `lint-cli-flags` denylist entry now guards the tombstone spelling.

### Examples (`workflows.md` §1, `agents/lua-skill-builder.md`, `commands/lua-init.md`)

- `lua init --with-examples` examples do not compile: `tsc --strict` (TypeScript 5.9.3) against the installed 3.33.0 typings reports 23 errors in 10 files (`Channels.email.send` `body`→`text`, passthrough `body`→`data`, a non-existent `Payments`, `Orders.list`, `job.jobId`, unchecked `User.get()` nulls, broken relative imports). Builder agents mirror their layout only.

### Confirmed already correct

- `/lua-template`: the "Source agent has no active version" refusal is exit 10 (`http_400`), as the slash already stated (`src/errors/cli.error.ts` maps 4xx other than 401/403/404 to `CLI_EXIT.FORBIDDEN`).

## 1.2.0 — 2026-09-12

Verified against lua-cli 3.33.0 source; hook-based production gate (`confirm-deploy.mjs` on every Bash call, env-prefix aware permission template); plugin-scoped MCP tool names; six new slash commands (`/lua-env`, `/lua-integrations`, `/lua-status`, `/lua-version`, `/lua-workflow`, `/lua-template`); `cli-reference.md` and `workflows.md` knowledge files; live five-agent E2E. See the `v1.2.0` release.

## 1.1.0

Typed CLI auth (PRO-1042): `X-Lua-Client` identification of plugin API calls, credential-class reporting. See the `v1.1.0` release.
