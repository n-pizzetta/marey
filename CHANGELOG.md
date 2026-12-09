# Changelog

All notable changes to Marey (formerly ccblackbox) are tracked here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) loosely;
versioning follows [SemVer](https://semver.org/).

## [Unreleased]

### Planned

- Front-end: split `SessionDetail.tsx` (66 KB → 4 sub-components per tab).
- Sub-Agent Tree component.
- Cross-Session Patterns component.
- Delta vs `~/.claude/usage-data/report.html` view.
- Tests: parser unit tests around `mapFrictions`, `linkClearedChains`,
  `reassignLiveToChainTail`, plugin-cache merge.
- CI: `.github/workflows/ci.yml` (lint + typecheck + build matrix
  macOS/Linux).
- Per-session disk cache (`~/.claude/marey/cache/parsed/{id}.json`)
  with mtime invalidation, so cold start doesn't re-parse the full set.

## [0.18.1] — 2026-12-09

### Fixed

- Now: Copilot CLI's monthly quota stayed at its last reading from before Copilot CLI 1.0.115, which stopped logging it in its session files, then fell to 0% at the next reset whatever was used since. Marey now asks Copilot CLI for it once a minute while the dashboard is open, through its headless server, with the reset date and the plan (the card says "live"). When it can't be asked and the quota has reset since the last reading, the month shows as not known rather than 0%.

## [0.18.0] — 2026-11-12

### Added

- Session detail: the Prompts chart (Overview) and the flight data (Timeline) zoom. Drag across a chart to zoom on a stretch, pinch (or ctrl / ⌘ + wheel) to zoom in or out, swipe sideways to move; double-click or Reset zoom to come back. The scale follows what is in view, so one heavy prompt or turn no longer flattens the rest. Usage's tokens chart takes the same gestures.

### Fixed

- Claude Code sessions: recent Claude Code versions also write a copy of each request sent to the API in the transcript (`api-request-blob`, no timestamp). Marey read it as more prompts and replies, and since a prompt with no time seemed to come before everything, it could get every turn of the session: one huge bar on the Prompts chart, the others at zero. These copies are skipped now, and a prompt with no time takes no turn.

## [0.17.0] — 2026-11-12

### Added

- Session detail, Tools: "Raw JSON" in an open call shows the call exactly as the transcript wrote it, every field included. A call that started a sub-agent says the model and effort the sub-agent ran at (`sonnet-5.5 · high effort`), read from the sub-agent's own transcript: the call often names only `sonnet`, and no effort.
- Usage: the tokens chart stacks by project or by model, to see which models ran when. Drag across the bars to zoom on a stretch: the bars get finer, down to 5 minutes; double-click or Reset zoom to come back.

### Changed

- Usage: one color per project and per model across the page. The chart's colors are the Project league's when it is stacked by project, Model mix's when it is stacked by model, and the other card's bars stay gray, so a color never means two things. A project keeps its color when the range or the filters change. The six series colors are new, picked to stay apart for colorblind eyes too (blue and violet looked alike); the session list, Now and Journal use them.

### Fixed

- Session detail: the popovers of the header (quality, the verdict, the info dots) went under the tabs bar where they crossed it. They open over it again.

## [0.16.0] — 2026-11-12

### Changed

- Session detail, Tools: a call opens on its whole input and its whole result, read from the transcript when you open it, where it used to show the first 240 characters of the result and, for most tools, only a file path or a pattern. An edit shows its old and new text; a call that started a sub-agent shows the prompt the sub-agent was given and the report it sent back. The tab lists up to 5000 calls per transcript instead of 300, and prompts keep up to 50k characters instead of 1500.
- Four tabs instead of six: Now, Sessions, Usage, Journal. Health and Context are folded into the pages they serve:
  - What Health held is at the bottom of Usage, under Worth fixing, one line each: the recommendations, then only the checks that miss in the range, worst first. A line opens onto its fix and the sessions behind it; the checks that pass are counted. The anomaly flags are gone: the heaviest sessions are under Heaviest prompts, stuck sessions on Now.
  - Context is a tab of each session: what it had in mind at start, what it did to the memory, what it left on disk and what each sub-agent was given, then what its project's sessions left open. The project is the session's own, so it no longer changes when another session runs. The project-wide grid of sessions and memories is gone.
  - Old `#health` links open Usage.

### Fixed

- Sessions: the table orders and groups sessions by when they were last active, not when they started, so a session started yesterday and still in use today sits under Today. The column is now Last active; its tooltip keeps the start. The latest sessions on Now follow the same order.

## [0.15.0] — 2026-11-12

### Added

- Journal: time by client. On top of the page, the active time of this week, last week, this month or last month, by the folder sessions ran under: with projects in `~/work/<client>/<project>`, one line per client, which opens on its projects; what is outside goes under Other. The folder is found from where your sessions run; without such a layout, the lines are projects. "Export CSV" gives a line per day and client (date, hours in decimal, the projects behind them) to start a timesheet from. A client's time is the time with at least one of its sessions at work, so two clients worked side by side each count it.

### Changed

- Now: the plan bars no longer hatch the stretch the pace would still fill: the part not used yet stays empty. The forecast stays as the line under the bar.

### Fixed

- Journal: two projects of the same name in different folders (a `brain` under two clients) were shown as one, and copied together. They are two, named with their parent folder: `ADEO/brain`.

## [0.14.0] — 2026-11-10

### Added

- Prices for Claude Fable 5.2 and Mythos 5.2 ($8 / $40 per million tokens, cache reads $0.20) and for GPT-6.1 Sol and Terra. Fable 5.2 sessions were priced like Fable 5.1, 25% too high, and GPT-6.1 ones like GPT-5.4. The bare `fable` and `mythos` aliases now mean 5.2.
- Fast mode is priced: a Claude Code turn made in fast mode counts at twice its model's rates, as the API bills it, and shows as its own model (`Opus 5.5 (fast)`) in the model mix. It was priced at the standard rate, half its API value.
- Now: each plan bar says where it is heading. For the 5h window, from the last hour's pace: `limit at 16:40, 50m before the reset`, naming the running session behind most of it when several run, or `≈ 78% at the reset`. For the week and the month, from their pace so far. The hatched stretch of the bar is what the pace would still fill. It replaces "ahead of pace" on the cards. A projection, not a prediction: checked on 37 recorded 5h windows, it lands within about 5 points with under 2 hours left, and is rough beyond.
- Journal: a page of what was done each day, by project. Each session with a readable title, the pull requests it opened (linked) and the commits it made, the time spent (sessions running side by side count once), and a button to copy a day as Markdown for a standup: one project alone, or all of them when you say so. Claude Code, Codex and Copilot CLI.
- Claude Code sessions are named by the title Claude Code gives them (the one in the terminal's title bar) when you set none, instead of their first prompt.

### Fixed

- Sessions on Fable, Mythos, Opus 5 and 5.5 or Sonnet 5.5 that stayed under 200k tokens were read against a 200k context window unless the status line had reported its size, so their context fill, context score and the Timeline's window line were up to five times too pessimistic. These models only run at 1M in Claude Code: the window now comes from the model's row when no status line snapshot says otherwise. `models.json` takes an optional `window` for a model the table doesn't have yet.
- A command that only mentioned `git commit` (a search for it, an `echo`, a script or a file written through a heredoc) counted as a commit, `git -C <dir> commit` did not, and a command that made several commits counted as one.

## [0.13.1] — 2026-10-23

### Fixed

- A session that had ended kept its context line in the list (`ctx 19% · cache cold · Clear if the task is done`) for up to 6 hours. The line, its cache countdown and its advice now only show while a session runs, for Claude Code, Codex and Copilot CLI alike; an ended session's view keeps only its last context, labelled as such.
- Escape in a popover of the session view (the quality chip, an ⓘ, the context verdict) also closed the session.
- A failed poll (a server restart) swapped the sessions for demo data and closed the open session. The last sessions now stay, and the settings menu says the server stopped answering.
- Export did nothing while a session's details were loading or after they failed to load. It now loads the full session first.
- ↑ / ↓ / j / k could skip a session when a poll reordered the list (sorted by usage or active time).
- A file version that could not be loaded showed as an empty file, or its diff as a whole new file. It is now named, with a retry.
- Focused on a prompt past the first 300 calls, the Tools tab said "No tool sequence available".
- With sessions in range but none matching the filters, the empty state said to try a broader range.
- Older models (Opus 4, 4.1 and 4.5, Sonnet 4 and 4.5, Haiku 3.5, `claude-3-*` ids) were priced at another model's rate. Haiku 5.5 cost 10 times its price; its requests over 100k prompt tokens now pay its long-prompt rate. Sonnet 5.5 cache reads cost $0.10, not $0.20.
- Sessions that switch models (sub-agents on Haiku, say) had their cache savings, the usage chart's API value, the per-prompt cost breakdown and the overview's split by kind priced with a single model.
- One malformed record in a transcript or a session-meta file stopped every parse and froze the dashboard.
- With the capture hook, a session's tool calls could show twice.
- Turns after a session's 100th prompt all counted in the 100th. A renamed session kept its first title, and `/clear` chains missed titles set late in a transcript.
- An open running session's API value, prompts and calls froze when it was opened, and it still read "in progress" once it had ended.
- The spike analysis only searched the sessions left by the Sessions filters, dropped the prompt still running, and three of its checks never fired.
- On Usage, a session started before the range brought all its tool calls, active time and prompts, and the chart's bars didn't start on the hour or at midnight.
- When `settings.json` pointed at Marey's status line through another spelling of its path (a symlinked config folder, `~`), the status line ran itself in a loop, spawning processes without end. `/marey:limits` now recognizes it however its path is written, the wrapper never runs itself twice, and a previous status line that hangs is stopped after 3 seconds.
- `/marey:limits` replaced a symlinked `~/.claude/settings.json` with a plain file and reset its permissions. It now writes through the link and keeps them.
- The plugin hook could keep running after a tool call until Claude Code closed its input; it now exits within 1.5 s. Its cache folder, the usage limits and the live context snapshots are now readable by your user only.
- An insights report that couldn't be read, or a dashboard file removed while being served, crashed the server. It now answers with an error.
- On Windows, "Reveal transcript" said it could not open the file even when Explorer had opened it.
- Deleting a ghost session could remove for good one resumed since the last refresh. It is now checked again first, and kept if its Claude Code runs or it was written in the last 10 minutes; a bulk delete skips those and says why. Deleted ghosts go to `~/.claude/marey/trash/` for 30 days.
- A Claude Code session running as another user (under `sudo`) could be shown as crashed.
- Messages copied into another transcript counted twice: a background fork's copy of its session, and the conversation an aside question or a compaction sub-agent starts from (about 3% of tokens on a real `~/.claude`). Each message now counts once, in the transcript it was written in, with its tool calls and their failures. A fork starts when it was forked: its active time, prompts and timeline no longer repeat the session it came from.

## [0.13.0] — 2026-10-22

### Added

- On Now, a running Claude Code session lists its sub-agents at work under its row: name, task, last call and how long each has run, and how many are done. Click one to see its calls.

### Changed

- In a session, the header scrolls away and the tabs stay on top, leaving the room below them to the tab.

### Fixed

- In a long session's Tools tab, a sub-agent's calls could sit under the call that started another sub-agent.

## [0.12.1] — 2026-10-22

### Fixed

- The cache hit of Claude Code and Copilot CLI sessions read about 100%: it now counts cache writes, input read fresh to fill the cache, as misses.

## [0.12.0] — 2026-10-21

### Changed

- The server stops re-reading your sessions while no dashboard tab is visible, and catches up as soon as one is.
- The server uses about ten times less memory: it keeps a light copy of each session and reads a session's calls, prompts and timeline when you open it.
- Each refresh does less: the plugin hook's capture files are read again only when they change, and running sessions are checked with one `ps` instead of one per session.
- A refresh reads only the lines appended to a Claude Code transcript that is being written, instead of the whole file again.

### Fixed

- The server forgets the transcripts that were deleted instead of keeping them in memory until it stops.
- Lines that hold the characters U+2028 or U+2029 were skipped in Claude Code transcripts, Codex rollouts, Copilot CLI sessions and the plugin hook's captures, with their tokens, calls and results.

## [0.11.2] — 2026-10-15

### Changed

- Context's project is independent of the Sessions project filter: a project filtered on Sessions
  no longer carries over to Context.

### Fixed

- On Usage and Health, the scope bar no longer shows as a darker band under the header: it sits on
  the page backdrop like the Sessions bar, and the charts no longer show through it when it sticks.

## [0.11.1] — 2026-10-15

### Fixed

- Picking a project on Context no longer filters Sessions, Usage and Health: Context keeps its own
  project. A project filtered on Sessions still carries over to Context.

## [0.11.0] — 2026-10-15

### Added

- **Context** page (5th tab): what agents have in mind at start and what they left on disk, for one
  project. A bar of the files every session reads in full (CLAUDE.md, its imports, the memory index)
  next to the memory files behind the index, green when re-read in the last 7 days; a grid of
  sessions with what each loaded, the sub-agents it launched and the repo files it wrote, then one
  row per memory file with what each session did to it; a session view with each sub-agent's brief
  and what it received (Explore and Plan get no CLAUDE.md or memory; a sub-agent gets its session's
  copy of the files as loaded at the session's start); a memory file view with its index line next
  to its own description; and what is still open (untracked files, files written outside the
  repo, plans, worktrees). It follows the provider switcher: Codex logs no instruction files and
  encrypts its sub-agents' briefs, Copilot CLI's instruction files are read from its system prompt.
  Served by `/api/agent-context` (`scripts/agent-context.mjs`).
- Project picker with search, on Sessions (replacing the plain list) and Context: type to filter,
  ↑ ↓ and Enter, sessions per provider.
- Copilot CLI gets its own provider color.
- Demo data (`pnpm seed:demo`): instruction files loaded at start, a memory folder that grows and
  is re-read, and an Explore sub-agent.

## [0.10.0] — 2026-10-15

### Changed

- Codex limits are live: while the dashboard is open, Marey asks `codex app-server` for them once a minute, as Codex's own TUI does, instead of waiting for a request to log them. An early reset or use from another machine shows up right away, and the card says "live". A window that hasn't started yet shows as idle rather than with a reset a full window away. Without Codex on the `PATH`, with an API key or offline, the limits still come from the session files.

## [0.9.1] — 2026-10-15

### Changed

- Sessions: the page scrolls as a whole, so the headline tiles leave the screen first and the table gets the height; its column header stays on top.
- Usage and Health: the range and filters head the section they drive (History, Checks), and stay on top while it scrolls, instead of the top of the page, where the current 5h window and the recommendations ignored them. Health loses the headline tiles.
- Usage's tokens-over-time chart starts where the usage starts (not at midnight for Today), so the bars no longer sit squeezed on the right.
- The settings menu is easier to read: the usage unit with what it means, one line for the data sources that lists only what needs a look and how to fix it, then the links. Its dot turns amber when a source needs a look.
- A Claude Code or Codex session's share of a limit says it is an estimate: those providers report one % per account, so use on the web or another machine is spread over this machine's sessions. The grey rest of their bars is this machine's ended sessions, not use from elsewhere as its tooltip said.
- The sessions board on Now is back to plain rows: no colored squares. Point at a session to light up its slice in the plan bars and read its share under them, or at a slice to find its session. Slices use muted colors, never the board's blue or green, and two running sessions no longer share one.
- The README's visuals show the usage-first pages.

### Fixed

- Claude Code sessions are read against their real context window. Transcripts don't say it (Opus 5.5 can run at 1M with no `[1m]` in its id), so a session that peaked under 200k was read against 200k: the session view said "98% of 200k" under a header saying "20% of 1M", and context quality and the Context headroom check were off. The window now comes from the session's status line snapshot, else the latest one of the same model.

## [0.9.0] — 2026-10-15

### Added

- Copilot CLI sessions, as a third provider next to Claude Code and Codex: tokens, API value and the AI credits each session used, prompts, tool calls with failures, sub-agents, and live state on the sessions board (a question or a permission prompt waiting for you, working, your turn).
- Now is about your plans: one card per provider with Claude Code's and Codex's 5h and weekly windows and Copilot CLI's monthly quota of AI credits, each with its reset time and a tick for the time elapsed. Each bar is split by running session, in the colors of the sessions board below, which shows each running session's share of the limit.
- Codex's and Copilot CLI's limits come from their own session files, with no setup. The top bar shows each provider's fullest window.
- `/marey:limits` gives Copilot CLI a status line when it has none: the context used and whether its 5-minute prompt cache is still warm (`ctx ━━━───── 33% │ cache warm 3m`), with a `/clear` hint once a large context's cache is cold. Run `/marey:limits` again to get it.

### Changed

- The current 5h window breakdown (what used it, by project, session and prompt) moved from the limits pill's panel to the top of Usage, for Codex too. Recommendations leave Now; Health keeps them.
- The settings button replaces the profile chip.

### Fixed

- The status line no longer lets an idle session's stale limits overwrite fresher ones: `limits.json` keeps the freshest reading of each window, and `limits-history.jsonl` only grows when the window or its % does (it used to log every flip, then halve itself, keeping about 17 hours).
- A warm 5-minute prompt cache no longer always shows as expiring soon: the warning starts in its last third.

### Removed

- Gamification: the Progress page, badges, levels, XP, streaks and their toasts. It may come back once the rest is mature; `~/.claude/marey/badges.json` is left untouched.

## [0.8.0] — 2026-10-12

### Added

- Recommendations backed by your own sessions, at the top of Now and Health: recurring setup errors (unmatched zsh globs, a shared Playwright browser, sandbox writes…), denied actions with narrow allow rules for the safe ones, and sessions left waiting on you, each in plain words with the sessions behind it, a line to copy and a prompt to paste into Claude Code. Marey never applies a fix itself.
- Now shows every running session by what it needs from you: a question or a plan to approve, done and waiting for your next prompt, or working, with how long and "Open terminal". The Now tab and the browser tab count the sessions that need you.
- A global provider switcher lists detected Claude Code and Codex sessions, remembers the selection, and scopes every page. Claude limits and badges are labelled explicitly and hidden in Codex views, which show today's Codex activity instead.
- `/marey:limits` also shows usage limits in Codex and Copilot CLI, through their own status line items: the context used and the 5h and weekly limits after the model in Codex (`[tui] status_line`), the plan usage in Copilot CLI's footer (`footer.showQuota`). `--uninstall` reverts both. If you already ran `/marey:limits`, run it once more: an update refreshes the Claude Code status line, not the other CLIs' settings.

### Changed

- The current 5h window opens from the limits pill instead of sitting on Now, and the badges strip leaves the home page (Progress keeps it).

### Fixed

- Codex installations now expose native `replay` and `update` skills through an explicit plugin manifest. The dashboard launcher resolves bundled scripts from the installed package, and updates use Codex's plugin manager.
- `/marey:replay` no longer prints `no matches found: …/marey-*.log` under zsh: old logs are cleared with `find` instead of a shell glob.

## [0.7.0] — 2026-10-06

### Changed

- The glass page navigation and session tabs are lit by a soft glint in the middle of their top edge instead of a white rim, and the selected tab by an even ring.
- **Session view header.** Calmer and shorter. The outcome, quality and project chips become one dim meta line over the title (*● project · model · date · Outcome in progress · Quality B 84.7*, colour on the values only; their explanations open under the title instead of over it). The summary leaves its Overview card for a dim two-line subtitle under the title, with "more" for the rest, and is skipped when it only repeats the title. The live status and context cards are gone: the context figures (*Context 7% · 67.5k / 1M · cache 57m*) and the verdict pill, whose reasons open from it, sit on the title's first line next to *Open terminal*, and the live state (running tool or idle, prompt and turns) is left to the session table, the Now page and the Tools tab. The tabs are built like the page navigation (a line icon before each label, the friction count as a plain amber number) and follow the title closely: the content starts up to about 190 px higher on a live session.
- The session view uses the same width and side gutter as the other pages instead of a narrower centred column, so its edges line up with the app header.
- **Tools tab.** The calls in order fill the main column, and a *By tool* card beside them counts the calls per tool, like the Overview's sidebar, instead of a Sequence / Summary toggle whose summary stretched across the whole width.
- The scope bar ends with the session count and the search field; the range and the filters stay on the left.
- **Session view structure.** Each tab answers one question, and each block has one home. *Overview* (how it went): four headline tiles that open their tab (active time and peak context, fresh tokens or API value, tool calls with failures and sub-agents), the Prompts chart without its Timeline / List toggle, frictions, and a summary of each other tab whose link lands on the right section. *Timeline* (what happened when): the chart, now with sub-agent calls and approximate friction markers, then the prompt list, which moved from the Overview. *Tools* (what Claude did): sub-agent calls nested under the Agent call that ran them, and a Failed view. *Tokens* (where the tokens and their API value went): By kind, and a new By prompt section that holds the per-prompt detail the Overview had. *Files* (what changed): the file versions, then the commits. "API value" is the only name for $, fresh or all tokens is always said, and "cacheR" / "cacheW" read "cache read" / "cache write".
- The demo data (`pnpm seed:demo`) runs a sub-agent from each Agent call and keeps a file history of the files it edits.

### Fixed

- `/marey:replay` opens the dashboard at once: the server takes the port before reading the sessions (a cold start could take 20 s, longer than the command waited), and the dashboard shows its loading screen until the first read is done. Each launch writes its own log, so a server being replaced can't garble it.
- On phones, the session view's close button is no longer pushed off screen by the usage limits: they move to a row of their own under the toolbar.
- The page navigation, the session tabs and the segmented toggles no longer show a focus ring after a mouse click followed by a key press; keyboard focus (Tab) still shows it.
- **Tool-call counts agree.** Sub-agent calls were counted in the tab, the headline tile and the By tool card, but missing from the list, the Timeline and the prompt badges (39 counted, 26 listed). The parser now nests each sub-agent's calls under the Agent call that ran it, matched by the agent id Claude Code writes in the call's result, else by its prompt, else by time, so every count is the same, the HTML export's list included.
- **One unit per figure.** A prompt shown in fresh tokens got its share of the session's API value (24.8k shown as 9.5% when it was 7.8% of the tokens); the share now follows the shown unit. The Overview's "Tokens" card, which drew API value shares under a token total, is now "API value by kind".

## [0.6.0] — 2026-10-06

### Added

- **Update notice.** When a newer Marey is published, a message says so as a session starts (*Marey 0.6.0 is available (you have 0.5.2) · run /marey:update*), the status line segment shows `↑ Marey 0.6.0 · /marey:update`, and the dashboard header shows `↑ 0.6.0`. `/marey:update` refreshes the marketplace and updates the plugin. The check reads the version in the repo's `plugin.json` on GitHub at most once a day, sends nothing else, and is off with `{"updateCheck": false}` in `~/.claude/marey/config.json` or `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`. It is Marey's only network request.
- **Open a running session's terminal** (macOS). *Open terminal* in the session view, and a `›_` chip on live rows in the table and on the Now page, bring the terminal running that session to the front. In Ghostty 1.3+ it focuses the exact window, tab and split, matched on the session title Claude Code shows in the terminal title, with a short-lived title marker on the session's tty when titles don't tell terminals apart. Other terminal apps are brought to the front as a whole. New route: `POST /api/sessions/:id/focus` (#65).

## [0.5.1] — 2026-10-05

### Fixed

- **Updating needs no manual restart.** After a plugin update, `/marey:replay` used to reopen the dashboard from the previous version still running on the port. It now stops an older Marey (or ccblackbox) server and starts the new one, and refreshes the status line wrapper copied by `/marey:limits`, so re-running `/marey:limits` after an update is no longer needed. The server reports its version at `/api/version`.

## [0.5.0] — 2026-10-05

### Added

- Icons next to the page tabs (Now, Sessions, Usage, Health, Progress); the active one takes the accent colour.

### Changed

- **Progress: click a badge to bring it forward.** The hover card is gone: hovering still tilts the card and moves its foil, and a click (or Enter / Space) opens it large, floating on the dimmed page and still following the pointer and swaying on its own, beside one panel with everything about it: the current tier and finish, the tier ladder with each target and unlock date, progress toward the next tier, how to earn it and whether it adds XP. Locked badges open too. Escape, the close button or a click outside closes it; ← / → or the arrows under the card move between badges. On a phone the card floats above the panel; with reduced motion it stays still.
- **Now: the 5h window panel reads in order**: the limit used, when it resets and the window's API value as three tiles, then *What's using it*: one bar split by project (filled to the used %, so the full bar is the limit) and the five heaviest sessions and prompts, each with its share of the window and its API value. The #1 card, the prompt / project / tool cards, the Elapsed tile and the Tools list are gone (tools stay on the Usage page). Shares are always of the window's API value, whether or not the limits are connected. While the window is idle the same card shows today's biggest consumers.
- **Progress: the Records podium loses its fire.** The #1 card now stands out with a thin gold glint that runs around its frame every few seconds, then rests (CSS only, run by the compositor; with reduced motion it is a still gold edge). #2 and #3 are unchanged.

### Fixed

- The Progress tab's count of new badges no longer shows a box behind the number.
- The header no longer lets the page tabs cover the 5h / 7d limits on narrower windows.
- Badge cards' shadow follows their rounded corners: the radius was sized from the window instead of the card.
- **Now: the 5h window panel no longer jumps or swaps its top session every few seconds.** Every running Claude Code session's status line overwrote the limits with its own last-known ones (an idle session holds a lower %, a window that reset days ago, or none), so the panel flipped between the real window and an inferred one, changed its ranking unit and resized. The server now keeps the freshest limits (later reset, then higher %), which also steadies the header gauge and the burn-spike banner. The ranking no longer depends on the limits, ties break on the id, and a session only overtakes another by more than 1% of the window.

## [0.4.0] — 2026-10-05

### Changed

- **Renamed to Marey.** The plugin is `marey@marey` and its commands are `/marey:replay` and `/marey:limits`; the repository is `n-pizzetta/marey`. Data moves from `~/.claude/ccblackbox/` to `~/.claude/marey/` on first run, with a link left at the old path so an installed status line keeps working; re-run `/marey:limits` to point it at the new folder. Browser settings carry over. See *Upgrading from ccblackbox* in the README.
- **Glass design**: a graphite palette and one glass element per view (the page navigation, or the tabs in the session view); everything else is flat or sits in one opaque card. The scope bar and header widgets are flat, headline figures share one card, table rows are rounded, numbers use the UI face with neutral amounts, and session panels get segmented toggles, neutral bars and quieter banners. The session view has a flat toolbar and a primary resume button.
- **Next up** shows a mini card of the next tier instead of a glyph; the tier colour now lives only on that card.
- **Badge cards**: each badge is a foil collector card whose finish is the tier (matte bronze, silver and gold sheen, holographic platinum that follows the pointer), with a line-art glyph in place of the emoji. Every tier has its own name and glyph that grows with it (Marathon: 5K, 10K, Half marathon, then Marathon, from jog to finish tape). Locked badges are face down. Progress, targets and unlock dates moved from the card to its hover card.

## [0.3.0] — 2026-10-05

### Added

- **Pages**: the dashboard is split into **Now** (5h window, live burn, live or latest sessions), **Sessions** (full-width sortable table, compare beside it), **Usage** (tokens over time, projects, models, tools, heaviest prompts) and **Health** (checklist, anomalies), switched from the header or with keys 1–4. Badges move to a page reached from the profile menu.
- **Scope bar**: range, project, status and search in one place, with the resulting count and a reset. Only Sessions, Usage and Health follow it; Now and Badges say they ignore it.
- Session **Timeline** tab: context fill, cumulative API value and fresh tokens per turn over time, with compactions, prompts and failed tool calls marked. It loads when you open a session, for review after the fact.
- Demo data (`pnpm seed:demo`) now includes compactions and failed tool calls.
- **Codex support**: sessions from the Codex CLI and IDE extension (`~/.codex/sessions/`, `$CODEX_HOME`) are parsed next to Claude Code ones: tokens (cached input apart), GPT pricing (GPT-6 and GPT-5.6 families, GPT-5.5, GPT-5.4), prompts, commands, patches, MCP calls and failures, code-mode scripts (including commands that outlive their script), sub-agents merged into their parent, thread names, the timeline against the reported context window, and `codex resume` in the session view. Rows are tagged `codex`; a Claude Code / Codex filter shows when both are present. Codex sessions stay out of Claude's 5h window, badges and Claude-specific health rules. `pnpm seed:demo` also writes `.demo-codex/`.
- **Progress** tab (key 5, was the profile menu's Badges page) with a count of unlocks you haven't seen.
- Achievement toasts when a badge unlocks or you level up, wherever you are in the dashboard.
- **Next up**: the badges closest to unlocking, limited to ones that reward good practice, on the Now page and the Progress page.
- Header chip: XP bar, "+N XP" when XP comes in, and a dimmed flame when today's streak is still to be earned.
- **Hot spots** on the Now page: the session eating most of the 5h window as a hero card, with the runners-up and the leading prompt, project and tool. It turns amber when one session takes half the window and red, with a warning, when one of three or more takes three quarters. While the window is idle it shows today's biggest consumers instead of an empty panel.

### Changed

- Logo and favicon: the red recording dot is gone, leaving the session trace.
- README: hero image, one animated demo per feature, and install via `/plugin`.
- The session list is a sortable table (status glyph with one dot per outcome, project, flags, usage, active time, start) with day headers; its order drives ↑ / ↓ in the session view. The help explains its glyphs.
- One headline-tile style (`KpiRow`) for the scope, the session view and the 5h window; the Tokens tab merges its bars, table and total into one Breakdown panel.
- One type scale (nine sizes, `--fs-xs` to `--fs-3xl`), sentence-case sans labels, mono only for values and code; about 260 CSS rules for removed markup are gone.
- Session view: one line per tool call in fixed columns, one chip style in the header, tool and file counts on the tabs, Export as a labeled button.
- On phones the Sessions page scrolls as a whole, and the limits and the profile chip get their own header row.
- The level now comes from XP earned by how Claude Code sessions were run (commits, tests, lint, context score, good-practice badges) instead of tokens spent. XP is kept per session in `badges.json`, so the level no longer drops when old transcripts are cleaned up or a session crashes. Level titles no longer borrow job titles.
- Context hygiene only counts ended sessions.
- Toasts stay while hovered, focused or in a background tab.
- The header streak follows the badge rule: a quiet weekend no longer resets it.
- The Now page's Projects card uses each project's color from the session list instead of a color by rank (a clash in the card takes the next free color).
- The Now page's session and project lists are ranked by what their % shows (API value when limits are connected).

### Fixed

- The Now page's Top prompts counted the whole cost of a prompt that started before the 5h window; only its turns inside the window count now.

## [0.2.0] — 2026-10-02

### Security

- The server now listens on `127.0.0.1` only (it was reachable from the local
  network), rejects foreign `Host` headers (DNS rebinding) and cross-site
  state-changing requests (CSRF), in production and in the Vite dev server.
- Delete endpoints only accept sessions classified as ghosts.
- `pnpm parse` writes its dump to `~/.claude/ccblackbox/sessions.json`
  instead of `public/` (the build copied it into `dist/`, so it would have
  been published to npm); `dist/sessions.json` is excluded from the package.
- The capture hook writes owner-only files (0600) and validates the session id.
- Fonts are bundled instead of loaded from Google Fonts: the dashboard makes
  no network requests. The insights report is served with a CSP sandbox.

### Added

- Context and prompt-cache advice for live sessions: the status line wrapper
  records a sanitized per-session snapshot and appends a short
  `ctx ━━━───── 33% │ cache warm 59m` segment to the status line (values colored
  by level; the fallback line shows the 5h window and its reset, and the 7d
  window only from 80%); session rows show the context
  fill and a cache countdown, and the session view a keep going / compact /
  clear verdict with its reasons.
  The wrapper also keeps a small history of the 5h / 7d limits. Re-run
  `/ccblackbox:limits` to refresh an installed wrapper.
- Rankings tab with podium, badges, health / streak / level banner and project
  league; usage unit selector (fresh tokens or API value) in settings. The
  dashboard has two tabs (Rankings, Analysis): the current 5h window and a live
  burn line moved to Analysis, and the Live sessions block is gone (the session
  list shows live sessions with their context and cache state).
- Session view: panels on a darker page, headline tiles (time, tokens, messages,
  tools, files, commits, sub-agents), a two-column overview with previews of
  the Tools, Tokens and Files tabs, prompts in the chosen usage unit, and a
  "Copy resume command" button in the header.
- Sticky top bar with the usage limits, in-list filters with removable chips,
  day-grouped session cards. The sidebar is gone.
- `CLAUDE_CONFIG_DIR` support: parser, API, hook and status line read the
  Claude config dir from it when set, like Claude Code does.
- `pnpm seed:demo` (`scripts/seed-demo.mjs`) generates a synthetic Claude
  config dir for development and screenshots; the README screenshot uses it.
- `CONTRIBUTING.md`.
- Real usage limits: `/ccblackbox:limits` installs a status line wrapper
  that records Claude Code's `rate_limits` (5h and 7-day `used_percentage`,
  `resets_at`) to `~/.claude/ccblackbox/limits.json` and keeps rendering the
  user's previous status line. The dashboard shows both limits, anchors
  the 5h window exactly on `resets_at` and runs spike detection on the
  real %. New `/api/limits` endpoint.
- Pricing overrides: `~/.claude/ccblackbox/models.json` adds or corrects
  model prices locally. Costs that include a model missing from the table
  are marked `~` with a tooltip (header, model mix, session detail,
  compare).
- A Settings button in the sidebar (with the current 5h limit as a hint)
  replaces the fake profile block, which showed a hardcoded name and email.
- Logo and favicon.

### Fixed

- The status line cache countdown no longer freezes while a session is idle:
  `/ccblackbox:limits` sets `statusLine.refreshInterval` to 30 seconds (an
  existing value is kept). Re-run it to apply to an installed wrapper.
- Dev and production servers share one API module (`scripts/api.mjs`): the
  insights report and `/api/report-status` now work under `pnpm dev`, and
  "reveal in file manager" works on Linux and Windows.
- Status line: if the chained status line fails or prints nothing, the
  wrapper shows its own line instead of a blank one. The installer refuses a
  non-object `settings.json`, writes atomically, and `--uninstall` always
  cleans up its files.
- Range totals (header, model mix, project rollup, top sessions) only count
  the turns inside the selected range, per model; "Today" used to include
  the whole cost of any session touched today.
- Price ratios in tooltips are computed from the session's model (cache read
  is 0.05x input on Opus 5.5, not 10%); stale advice (Glob/Grep, "caveman
  mode") removed; help overlay shortcuts match the code.
- Session compare shows files edited; the tools chart shares are of all
  calls; long tool names (MCP servers) are truncated with a tooltip.
- /insights friction kinds (tool_failure, user_rejected_action,
  misunderstood_request…) map to the right category.
- Deleting a ghost also removes its sub-agent transcripts and capture file.
- An empty ~/.claude shows an empty dashboard instead of demo data; demo data
  is dated relative to now and priced from the model table.
- `/ccblackbox:replay` starts the server in the background and forwards its
  arguments.
- Tokens and costs were counted about 2x: Claude Code writes one transcript
  line per content block, each repeating the message's usage. Lines are now
  merged per API message (last usage wins).
- Sub-agent transcripts (`<session>/subagents/*.jsonl`) are now read: their
  tokens, cost and tool calls were missing (up to 3x the main thread).
- Transcripts are looked up by session id: the cwd-based path missed projects
  whose path contains `.` or `_` (their sessions showed a fraction of their
  real cost), and worktree sessions.
- Numbers (tokens, cost, durations, counts, timeline) now always come from the
  transcript. `/insights` session-meta is a snapshot written in batch, so it
  only enriches goal, summary, outcome and frictions.
- Every tool is counted (MCP tools grouped per server, Task*, Skill,
  WebSearch, AskUserQuestion…); ~15% of tool calls were dropped.
- Durations are active time (idle gaps over 5 min excluded); wall-clock is
  kept as `wallMs`. Timelines use real timestamps instead of evenly spread
  placeholders; commits come from `git commit` calls in the transcript.
- Sessions without a facet show outcome "unknown" instead of
  "partially_achieved"; commands, interrupts and compaction summaries no
  longer count as user prompts.
- "Ghost" now means an empty session or one whose Claude Code process died.
  Sessions `/insights` hadn't analyzed were all shown as ghosts.
- 1h cache writes are priced at 2x input in the cost breakdowns.
- Re-parsing: unchanged transcripts are cached (a full pass is ~0.4 s instead
  of ~3.4 s), re-parses are throttled to one per 5 s, and `/api/sessions`
  answers 304 via an ETag when nothing changed (it resent ~15 MB every 5 s).
- The capture hook kept every tool call waiting ~1.5 s (an un-cleared stdin
  timeout); it now exits in ~25 ms. Bash output previews are captured.
- The parser no longer moves Claude Code's own `~/.claude/sessions` pid files
  into `.stale/`; dead sessions are classified in memory.
- Server: a clear message instead of a crash when the port is taken; invalid
  `--port` values are rejected.

- Models and costs: only Opus 4.7 / Sonnet 4.6 / Haiku 4.5 were known, and
  every other model (Opus 5.5, Fable 5.x, Sonnet 5.x, Opus 4.8…) was shown as
  "opus-4.7" and priced at a stale $15/$75 per MTok, inflating costs roughly
  4x. Model ids are now normalized generically (`claude-opus-5-5[1m]` →
  `opus-5.5`, future ids included), priced from current public rates
  (per-model cache reads, 5m vs 1h cache writes), and priced per turn so
  sessions that switch models cost right. Pricing lives in one place:
  `scripts/models.mjs`, shared by the parser and the UI.

### Fixed

- The status line no longer lets an idle session's stale limits overwrite fresher ones: `limits.json` keeps the freshest reading of each window, and `limits-history.jsonl` only grows when the window or its % does (it used to log every flip, then halve itself, keeping about 17 hours).
- A warm 5-minute prompt cache no longer always shows as expiring soon: the warning starts in its last third.

### Removed

- Dead code: `FrictionPanel`, `Heatmap`, the `StatsStrip` wrapper, and ~110
  CSS rules that matched nothing.
- `--export`: it always crashed, and an exported page had no data source.

### Changed

- Renamed from `claude-replay` to `ccblackbox` (the former name is taken on
  npm). The plugin cache moved from `~/.claude/claude-replay/cache/` to
  `~/.claude/ccblackbox/cache/`.
- The 5h budget setting (hand-picked USD cap, default "$165") and the manual
  window "calibrate" control are gone. They are replaced by the real usage
  limits Claude Code reports to the status line.
- Fixed all ESLint errors (React hooks purity / set-state-in-effect rules,
  typed Vite dev middleware).

## [0.1.0] — 2026-04-28

First version. Pre-release, not yet published to GitHub.

### Added

- Initial Vite + React 19 + TypeScript 6 dashboard with:
  - Session list (virtualised, filterable, keyboard-navigable).
  - Session detail overlay (Turns / Artifacts / Quality / Frictions tabs).
  - Session compare view.
  - Fleet dashboard (13 analytics cards: live ticker, 5h burn, top
    sessions, token time series, model mix, project rollup, tools
    heatmap, anomaly flags, burn-spike banner / drill-down, etc.).
  - Activity heatmap, friction panel, budget editor, help overlay.
- `scripts/parse-sessions.mjs` (979 lines) parsing every session
  reachable from `~/.claude/`:
  - `usage-data/session-meta/*.json`, `usage-data/facets/*.json`
  - `sessions/*.json` (live PIDs, with liveness recheck)
  - `projects/{slug}/*.jsonl` (full transcripts)
  - `file-history/{id}/{hash}@v{n}` (versioned file snapshots)
  - `token-optimizer/quality-cache-*.json`
  - `history.jsonl`
  - `ccblackbox/cache/{id}.jsonl` (PostToolUse hook output)
- Cleared-chain linkage (sibling sessions sharing `cwd` + `customTitle`
  with sequential `mtime`) and live-tail reassignment.
- Ghost-session detection (empty / crashed / orphan) with Trash /
  `.stale/` quarantine.
- Vite dev middleware exposing `/api/ghost/*`, `/api/file-history/*`,
  `/api/parse-error/*` for in-dashboard cleanup.
- Mock data fallback (8 sessions) so the UI renders without
  `~/.claude/` populated.
- `LICENSE` (MIT), `README.md`, `ARCHITECTURE.md`.

### Plugin packaging

- `.claude-plugin/plugin.json` + `.claude-plugin/marketplace.json`
  registering ccblackbox as a Claude Code plugin (validated with
  `claude plugin validate`).
- `commands/replay.md` — `/replay` slash command spawns the dashboard
  server and opens the browser.
- `hooks/hooks.json` + `hooks/capture.mjs` — `PostToolUse` and `Stop`
  hooks append per-tool entries to `~/.claude/ccblackbox/cache/{sessionId}.jsonl`.
- Parser merges those entries into `Session.toolSequence` (transcript
  entries take precedence on near-simultaneous duplicates within
  500 ms). Adds `Session.pluginCapture` metadata
  (`{ entries, lastEventAt, stoppedAt }`) and a cyan badge in
  `SessionList` when present.
- `scripts/serve.mjs` — production HTTP server (also the npm `bin`):
  - In-memory parsed cache, refreshed on `~/.claude/` change.
  - SPA fallback for `dist/`.
  - Migrated `/api/ghost/*`, `/api/file-history/*`,
    `/api/parse-error/*` from `vite.config.ts` so they work in
    production builds and from the plugin.
  - Flags: `--port`, `--no-open`, `--export <path>`.

### Refactored

- `scripts/parse-sessions.mjs` exports `parseAllSessions()` and
  `summarizeSession()`; runs as CLI only when invoked directly.
- `serve.mjs` and `vite.config.ts` both serve the same API:
  - `GET /api/sessions` → light summaries (~400 KB for 387 sessions,
    96% smaller than the previous monolith).
  - `GET /api/sessions/:id` → full Session detail.
- `src/data/loadSessions.ts` — `loadSessions()` hits `/api/sessions`;
  new `loadSessionDetail(id)` fetches full data on overlay open.
- `App.tsx` hydrates `SessionDetail` lazily: list-derived summary
  first, then merges full payload once the fetch resolves.

### Fixed

- The status line no longer lets an idle session's stale limits overwrite fresher ones: `limits.json` keeps the freshest reading of each window, and `limits-history.jsonl` only grows when the window or its % does (it used to log every flip, then halve itself, keeping about 17 hours).
- A warm 5-minute prompt cache no longer always shows as expiring soon: the warning starts in its last third.

### Removed

- `public/sessions.json` and `dist/sessions.json` (10 MB monolith).
  No longer the data path; gitignored.
- `pnpm parse` from `pnpm build` (parser only runs at server startup
  or on demand now).

### Privacy

- `public/sessions.json` and `dist/sessions.json` ignored from day one.
- Plugin install via local `directory` source intentionally pulls the
  working tree (including untracked files) — published `github` source
  installs respect gitignore.
