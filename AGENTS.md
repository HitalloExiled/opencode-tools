# AGENTS.md — working on `opencode-tools`

Agent-facing operating notes for the **parent** repo. It is the bootstrap/glue
layer: agent skills + agents, and the OpenCode plugins
vendored as **git submodules**. The product code mostly lives *inside the
submodules*, not here — read that before touching anything.

Two project knowledge files back the Rune-desktop work (they live in the repo,
not in machine-local notes, so they survive compaction and new machines):

- [`opencode-rune.md`](opencode-rune.md) — engine/contract semantics for the
  native Rune desktop + Psychoscript (hover, `grow`/layout, drag & drop, theme
  tokens, desktop operation): measured discoveries, cited to source. Read it
  before diagnosing any hover/layout/drag behavior.
- [`.opencode/skills/opencode-desktop/SKILL.md`](.opencode/skills/opencode-desktop/SKILL.md) —
  the operational recipe to bring up, drive and capture evidence from the
  desktop (launch, scrot/xdotool, pixel measurement, ffmpeg video). It is a
  **project skill** under `.opencode/skills/`: OpenCode discovers it natively
  when working in this repo — it is NOT globally installed by `setup.sh`. Load
  it as the `opencode-desktop` skill whenever validating a UI change.

## ⚠️ Submodule dependency (read this first)

`opencode-tools` does **not** contain the plugin source. Five submodules are
vendored in — the four plugins plus the shared GUI library:

| Path | Repo | What it is |
|---|---|---|
| `plugins/memory` | [opencode-memory](https://github.com/HitalloExiled/opencode-memory) | summaries, session timeline, cross-session search, index maintenance |
| `plugins/notes` | [opencode-notes](https://github.com/HitalloExiled/opencode-notes) | `notes.*` tools + notes skill + desktop side-panel GUI + `<notes-context>` session injection, over `notes.db` |
| `plugins/plans` | [opencode-plans](https://github.com/HitalloExiled/opencode-plans) | `plans.*` tools + desktop side-panel GUI, over a dedicated `plans.db` |
| `plugins/stats` | [opencode-stats](https://github.com/HitalloExiled/opencode-stats) | statistics side panel (tok/s gauge + history + tools/reasoning) and the session system-prompt viewer, captured server-side |
| `plugins/lsp` | [opencode-lsp](https://github.com/HitalloExiled/opencode-lsp) | `lsp.*` navigation tools (definition, references, hover, symbols, implementations, calls) and error diagnostics appended to file edits, over the V1-shaped `lsp` config block |
| `shared` | [opencode-shared](https://github.com/HitalloExiled/opencode-shared) | `opencode-shared/gui`: scroll nav (infinite scroll + Home/End/PageUp/PageDown), states, status chip, i18n factory, panel registration |

Consequences:

- **A fresh clone arrives with empty submodule dirs.** You must initialize
  them before anything builds or loads:
  ```bash
  git submodule update --init --recursive
  # or clone with --recurse-submodules
  ```
- **Each submodule pins a specific commit** of its own repo. The parent only
  stores that SHA (the "pointer"), not the files.
- **Never edit submodule files and commit them from the parent.** Changes to
  `plugins/memory/**`, `plugins/notes/**`, `plugins/plans/**`,
  `plugins/stats/**`, `plugins/lsp/**` or `shared/**` must be committed **inside
  the submodule repo first**, then the parent pointer is bumped. Doing it backwards
  produces a dirty/invalid submodule state.
- **The parent's typecheck/test only see submodule code once it is
  initialized** — an empty submodule dir means those files are absent.
- **The Psychoscript GUIs are self-contained** (ADR 0001): each plugin bundles
  its GUI with esbuild from `src/gui/` and imports nothing from `opencode-shared`
  — except `threads`, which consumes `opencode-shared/gui-psychoscript`. The
  checked-out `shared/` submodule is the development tree; `setup.sh` links it
  into the plugins' `node_modules`.

`setup.sh` automates all of this (see below): it runs
`git submodule update --init` for all of them, symlinks the plugins into
`~/.config/opencode/plugins/`, runs `npm install` inside each, links the shared
package in, and builds every GUI plugin's Psychoscript bundle
(`gui/dist/init.js`) with esbuild.

### Branch protocol (never commit on `main`)

`main` is the user's branch. Agents **never commit or push on `main`**, in the
parent or in any submodule, and never merge into it without an explicit OK.

1. Start from the current `main`: `git fetch origin && git switch main &&
   git merge --ff-only origin/main`.
2. Branch: `git switch -c <type>/<slug>` — `feat/`, `fix/`, `chore/`, `docs/`
   or `refactor/` plus a short kebab-case slug. One branch per repo touched.
3. Work and commit on the branch (checks first, see the build/test sections).
   Pushing the **branch** is fine; pushing `main` is not.
4. Report the result and **wait for the user's explicit approval** — in-app
   validation when the change has UI.
5. After approval, in dependency order:
   - `git switch main && git merge --no-ff <branch> && git push origin main`
     in the submodule(s) first, then delete the branch;
   - on the parent branch, re-point the submodule pointer at its new `main` tip
     and commit that bump;
   - merge/push the parent the same way.
6. **No dead branches**: a merged (or abandoned) branch is deleted right away —
   `git branch -d <branch>` locally and `git push origin --delete <branch>` when
   it was pushed. Never leave a stale branch behind.
 7. **Conclude the plan on merge**: once a plan's merges have landed (all repos
    merged and pushed, branches deleted, the parent last), always conclude the
    plan record — `plans.status` with `value: "done"`. The final merge is the
    plan's completion signal; never leave a merged plan `running`.

If a repo already sits on local `main` commits, leave them alone and tell the
user; never rewrite, move or drop them by yourself.

### Commit protocol (shared → plugin → parent)

Every commit below lands on a branch first (§ Branch protocol); `main` only
receives them on approval.

For a change inside `shared`:

1. `cd shared` → branch → commits (+ tag when the API changes).
2. In each affected plugin: branch → bump the `opencode-shared` commit in
   `package.json` + lock → commits.
3. Back in `opencode-tools`: branch → `git add shared plugins/<name>` → pointer
   commit.
4. Push the branches so every SHA a pointer refers to exists upstream.

For a change inside `plugins/notes`, `plugins/memory`, `plugins/plans`,
`plugins/stats` or `plugins/lsp`:

1. `cd plugins/<name>` → branch → commits.
2. Back in `opencode-tools`: branch → `git add plugins/<name>` → pointer
   commit, pushed so the SHA exists upstream.

On approval, merge `shared` first, then each plugin (bumping its pinned
`opencode-shared`), then re-point the parent at the new submodule tips and merge
the parent last. The submodule **must** be pushed before the parent, or the
parent points at a SHA that doesn't exist upstream yet. Keep the parent's
`shared` pointer and the plugins' pinned commits on the `main` tips.

## Layout

```
opencode-tools/
├── setup.sh            # the ONLY OpenCode coupling: links + DB + deps bootstrap
├── agents/             # versioned agent definitions (Senior.md, Research.md)
├── .opencode/          # project skills (skills/<id>/SKILL.md) — OpenCode discovers natively; NOT globally installed
├── plugins/
│   ├── memory/         # SUBMODULE → opencode-memory
│   ├── notes/          # SUBMODULE → opencode-notes (its own AGENTS.md)
│   ├── plans/          # SUBMODULE → opencode-plans (its own AGENTS.md)
│   ├── stats/          # SUBMODULE → opencode-stats (its own AGENTS.md)
│   └── lsp/            # SUBMODULE → opencode-lsp (its own AGENTS.md)
├── shared/             # SUBMODULE → opencode-shared (opencode-shared)
└── README.md
```

The content (`skills/`, `agents/`, `plugins/`, `shared/`) is
harness-agnostic; all OpenCode wiring lives in `setup.sh`.

## Parent-level build / typecheck / test

Run from the `opencode-tools/` root:

```bash
bun install                                  # root deps (@opencode/* v2, typescript, zod, bun types)
bun run typecheck                            # tsc --noEmit over plugins/**/*.ts
bun run test                                 # = bun test plugins/memory/test plugins/notes/test plugins/plans/test plugins/stats/test plugins/lsp/test
```

Notes on scope:

- The root `tsconfig.json` typechecks `plugins/**/*.ts` (the server `.ts` files
  of the submodules). The **GUI sources** (`src/gui/*.ts`) are *not* covered
  here — each plugin's own `typecheck:gui` covers them, and `plugins/*/test/**`
  is excluded too (tests run under `bun test` only; see
  `docs/adr/0001-gui-psychoscript-esbuild.md`).
- `bun test` only picks up submodule tests once the submodules are
  initialized. Run each plugin's own scripts for its full build:
  - **shared** → `shared`: `npm run typecheck`, `npm test`, `npm run build`
    (guide: **`shared/AGENTS.md`**)
  - **notes** → `plugins/notes`: `bun run gui:build`, `bun run typecheck:gui`
    (full guide: **`plugins/notes/AGENTS.md`**)
  - **plans** → `plugins/plans`: `bun run gui:build`, `bun run typecheck:gui`
    (full guide: **`plugins/plans/AGENTS.md`**)
  - **stats** → `plugins/stats`: `bun run gui:build`, `bun run typecheck:gui`
    (full guide: **`plugins/stats/AGENTS.md`**)
  - **lsp** → `plugins/lsp`: `bun run typecheck`, `bun test test`
    (full guide: **`plugins/lsp/AGENTS.md`**)
  - **memory** → `plugins/memory`: `bun run typecheck`, `bun run typecheck:gui`,
    `bun run gui:build`, `bun test test` (product docs:
    `plugins/memory/README.md`)

## Per-submodule docs

| Submodule | Doc |
|---|---|
| `plugins/notes` | **`plugins/notes/AGENTS.md`** — build, the two typechecks, `bun test` from the parent, hot-reload dev loop, schema v9, `ctx.*` cheatsheet, git workflow |
| `plugins/plans` | **`plugins/plans/AGENTS.md`** — build, the two typechecks, `bun test` from the parent, hot-reload dev loop, plans schema, `ctx.*` cheatsheet, git workflow |
| `plugins/stats` | **`plugins/stats/AGENTS.md`** — server capture + GUI, the two typechecks, `bun test` from the parent, RPC, prompt classification, git workflow |
| `plugins/lsp` | **`plugins/lsp/AGENTS.md`** — LSP client/pool, config reader, fake-server tests, project boundary, git workflow |
| `plugins/memory` | `plugins/memory/README.md` — summaries, injection, cross-session search |
| `shared` | **`shared/AGENTS.md`** — the shared GUI kit, the `dist/` rule, the three-level commit protocol; `shared/README.md` for the API |

When working on a plugin, open *its* AGENTS.md/README first; this file only
covers the parent glue.

## GUI guideline

The side panels (`memory`, `notes`, `plans`, `stats`) share one visual and
behavioral contract: **`docs/gui-guideline.md`**. It covers the allowed tokens,
the type/spacing/radius scale, the shared components, infinite scroll and
keyboard navigation, i18n, accessibility, the `Panel` contract and the
shared → plugin → parent commit protocol. New panels start from it; components
used by two or more plugins go to `shared/`.

`bun run lint:gui` enforces the mechanical rules (`scripts/gui-lint.sh`): raw
hex colors, tokens that do not exist, PT literals outside `i18n.ts`/`setup.tsx`
and relative imports into `shared/`.

## Validating plugin UI in the OpenCode desktop

The full operational recipe — launch, drive with scrot/xdotool, measure pixels,
record video — is the **`opencode-desktop` project skill**
([`.opencode/skills/opencode-desktop/SKILL.md`](.opencode/skills/opencode-desktop/SKILL.md),
discovered natively by OpenCode); load it when doing this. Engine/contract
semantics (hover, layout, drag & drop, tokens) are in
[`opencode-rune.md`](opencode-rune.md). This section keeps the repo-specific
gotchas.

**Rule: every UI implementation is validated in the desktop — no exceptions.**
Any change to a panel, dialog, slot, pill, overlay or form (new or modified) must
be brought up in the OpenCode desktop and confirmed visually, with a screenshot as
evidence, before it counts as done. `bun test` + typecheck prove the function; the
desktop proves the screen. For UI work the desktop step is mandatory, not
optional — only pure server-logic with no UI surface may rely on tests alone.

The 2.6.x desktop is a native **Rune** app (Rust ELF), not Electron, installed
persistently in the sandbox. The mechanical gotchas, verified on this machine:

- Binary + launcher (persistent, survives restarts; `/tmp` is wiped):
  `/home/agent/.opencode/desktop/<version>/opencode` and
  `/home/agent/.opencode/desktop/launch-desktop.sh [version]` (ensures Xvfb `:99`,
  execs with `DISPLAY=:99`). It connects to the running service automatically.
  Re-extract from the .deb if missing:
  `https://opencode.ai/files/bin/<version>/opencode-desktop-linux-amd64.deb`.
- Capture/interact on `:99`: `DISPLAY=:99 scrot out.png` (real PNG 1600x1000; the
  read tool shows ~800x500, so read-coords ×2 = real) and
  `DISPLAY=:99 xdotool mousemove X Y click 1` / `xdotool key --clearmodifiers …`.
  The `computer-use` backend is a separate headless Wayland — drive `:99` with
  scrot/xdotool, not it.
- The window opens at **800x600 at (0,0)** (top-left), *not* maximized — the
  right/bottom of the 1600x1000 screen is black border and clicks there do
  nothing. **Fill it before clicking:** `DISPLAY=:99 xdotool search --name
  "OpenCode"` (two wids), then `DISPLAY=:99 xdotool windowsize <wid> 1600 1000`
  for each; the app re-lays out to fill. Runtime-only — re-run after each
  launch. Full recipe: the `opencode-desktop` skill.
- Panels open from the **command palette** (`Ctrl+K`) or the side-region **"+"**;
  plugin commands also bind keys (stats `mod+shift+s` / `mod+shift+i`). Panel
  commands need a real session (`ctx.sessions.current()`); the draft route is a
  no-op.
- Trust modal: "Enable plugin X?" appears at boot and after **every** plugin
  edit (FilesChanged re-prompts; the `policies plugin.use` allow does not
  suppress it — notes #400/#401). `scripts/desktop.sh` wraps the launch:
  default = normal load (pointer focus intact); `--dismiss` sends Tab →
  Return (the dialog autofocuses "Not now"; Tab lands on "Enable") — the
  reliable dismissal. `--dev` passes `--plugin-dir` + `--plugin-hot` but the
  modal STILL appears (verified 2026-12-18, note #414) and dev tier breaks
  pointer focus in plugin `ui.field` globally (notes #399/#405), so it is not
  useful here; `--stop` kills the instance.
- `gui/*.js` edits **hot-reload** into a running desktop (note #379) — no rebuild
  or service restart for the GUI half; a window reload is only a fallback if the
  app predates the plugin's contract. The plugin **server** half (RPC/hooks,
  `index.ts`/`src/**`) needs a service restart to pick up changes.
- Display libs (libxkbcommon-x11-0, libnss3, libgbm1, …) must be installed
  system-wide (sudo); they survive restarts.

Legacy: the Electron dev-mode procedure (dev service + reuse mode + triple-`--`
flags + CDP on `:9222`; notes #262/#269) applied to ≤2.5.x and is superseded by
the Rune desktop for 2.6.x — keep it only when you must run the v2.5.0 Electron
reference.

Record the steps if you discover a new gotcha (that is how this section came to
be).

## setup.sh (bootstrap)

`setup.sh` is the single place that ties this repo to OpenCode. It is idempotent
and, for the plugins, it:

- `git submodule update --init plugins/memory`, `plugins/notes`,
  `plugins/plans`, `plugins/stats`, `plugins/lsp` and `shared` (skipped if
  already present; warns if offline).
- Symlinks `plugins/memory` → `~/.config/opencode/plugins/memory`,
  `plugins/notes` → `~/.config/opencode/plugins/notes`,
  `plugins/plans` → `~/.config/opencode/plugins/plans`,
  `plugins/stats` → `~/.config/opencode/plugins/stats` and
  `plugins/lsp` → `~/.config/opencode/plugins/lsp`.
- Symlinks the notes skill: `plugins/notes/skills/notes/SKILL.md` →
  `~/.config/opencode/skills/notes/SKILL.md`.
- Runs `npm install --legacy-peer-deps` inside each plugin and `shared` (fresh
  clones have no `node_modules`).
- `npm link`s `shared` and links `opencode-shared` into each
  plugin, so the working tree is used instead of the git package. Falls back to
  a direct symlink when `npm link` cannot write the global prefix.
- Builds every GUI plugin's Psychoscript bundle (`npm run gui:build` →
  `gui/dist/init.js` in memory, notes, plans, stats and threads).
- Places `notes.db` under `~/.local/share/opencode/memory/` and `plans.db`
  under `~/.local/share/opencode/plans/` (never in the repo) and checks the
  runtime's built-in `node:sqlite`.

Re-running it is safe; use it instead of doing the submodule/symlink
steps by hand.

## Conventions / hard rules

- **UI copy is PT-BR; code is English.**
- **Every message the plugin displays — UI copy, toasts and synthetic/session
  messages — must exist in PT-BR and EN-US, with EN-US as the fallback.** This
  covers product strings only; agent chat replies follow the user's language and
  are not duplicated per locale. Code and identifiers stay English. Never
  hardcode a displayed string in a single language.
- **Never read OpenCode's `opencode.db` directly** — GUI/app data comes from the
  official `ctx.client.*` APIs only.
- **Tool descriptions fit the Code Mode catalog budget.** The catalog truncates
  a description around 119 characters, so keep it ≤110 with the load-bearing
  sentence first; parameter descriptions stay ≤6 words. Each plugin's tests
  enforce both.
- **Prefix-cache contract for session hooks (context → compaction/generate).**
  The server rebuilds `system` and `tools` for every request, and the provider
  (llama.cpp, `--cache-reuse`) caches the request prefix. The compaction request
  is built with the SAME `system` and `tools` as the agent loop — measured in
  2.4.4 (2026-12-03): `tools` are NOT emptied. So a plugin that pushes into
  `system` (or mutates `tools`) in the `context` hook MUST push the exact same
  bytes, in the same order, in the `compaction` hook (and in `generate` if the
  plugin registers it). A single missing part — even a constant rule of ~50
  tokens — shifts the tools block and makes the provider re-prefill the whole
  conversation. Use the cached render / a shared push helper, never re-render in
  `compaction`; keep the side effects (notices, summary capture, synthetic
  persistence) out of it. Contract tests: `onCompaction` in
  notes/memory/plans (`test/inject.test.ts`, `test/on-context.test.ts`,
  `test/context-e2e.test.ts`).
- **Memory layers stay independent.** `memory` (conversation history) and
  `notes` (curated knowledge) are separate plugins: each injects only its own
  rule, reads only its own store, and never mentions the other in code,
  comments or docs. Coordination between layers is an agent-level contract and
  lives here, not in plugin strings. Within the conversation layer, the
  compaction summary is an index to the session, not the session itself: a
  detail that matters is verified against `memory.history`, and a failed
  lookup is "not found yet", never proof of absence.
- **No `*.db` in the repo.** Databases live on disk under
  `~/.local/share/opencode/…` and are gitignored; override the notes DB with
  `$NOTES_DB` for isolated work.
- Respect each submodule's own AGENTS.md/README — they are the authoritative
  guides for their code.
- **GUI code used by two or more plugins lives in `shared/`**, imported as
  `opencode-shared/gui` — never copied between plugins.
- **Package names stay unscoped** (`opencode-notes`, `opencode-shared`):
  OpenCode 2.2.7 does not discover a local plugin whose `package.json` name is
  scoped (`@scope/name`); it disappears from the server inventory and its GUI
  never loads.

## Quick checklist for a change

Every repo touched gets a branch; `main` only moves on approval and the merged
branch is deleted.

- **Change inside `shared`**: edit → checks in `shared/` → branch + commits →
  approval → merge/push `shared`, delete the branch → bump the package commit in
  each affected plugin + merge/push each, deleting the branches → re-point the
  parent on its branch → merge/push the parent, delete the branch.
- **Change inside a plugin submodule** (`plugins/*`): edit → submodule
  typecheck/test → build (if GUI) → branch + commits in the submodule → pointer
  commit on a parent branch → approval → merge/push the submodule, delete the
  branch → re-point the parent at the new tip → merge/push the parent, delete
  the branch.
- **Change in `skills/` or `setup.sh`**: edit →
  `bun run typecheck` (and `bun run test`) at the root → branch + commit in the
  parent → approval → merge/push, delete the branch.
- **Fresh machine**: `git clone --recurse-submodules …`, then `bun install`,
  then `./setup.sh`.
