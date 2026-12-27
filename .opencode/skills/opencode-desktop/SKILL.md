---
name: opencode-desktop
description: "Operational recipe to bring up, drive and capture evidence from the OpenCode Rune desktop (the native 2.6.x app on Xvfb :99) for validating plugin GUI changes — launching scripts/desktop.sh, interacting via scrot/xdotool, measuring pixels, and recording video with ffmpeg x11grab for animated interactions. Use this skill whenever a plugin panel, overlay, dialog or card change needs live validation in the desktop, when testing hover, drag & drop, layout or responsive behavior, or when a screenshot or screen recording must serve as UI evidence."
---

# Validating plugin UI in the OpenCode desktop

The OpenCode desktop (2.6.x) is a native **Rune** app (Rust ELF), not Electron.
It runs on a virtual X display (`:99`) inside the sandbox. This skill is the
working recipe for bringing it up, driving it and capturing evidence — the
techniques this repo uses to validate every UI change.

Engine/contract semantics (hover, `grow`/layout, drag & drop, theme tokens, the
Psychoscript contract) live in [`opencode-rune.md`](../../../opencode-rune.md) —
read it before diagnosing a behavior; this skill is the *operational* side.

## When the desktop is worth it

The desktop is an **acceptance and timing** tool, not a logic-verification tool.

- **Worth it:** temporal/live changes, plugin ↔ app-shell integration (panel
  registration, palette, slots, pills), and hover / drag / layout / animation
  behavior — things only the running screen can prove.
- **Not worth it:** plan CRUD, flow rules, DB / injection / compaction logic —
  the test suite proves those faster and more reliably.

**Every UI implementation is validated in the desktop — no exceptions.** A
screenshot is the evidence. Animated interactions (sliding chart, drag & drop,
pan/zoom, transitions) need **video** evidence, not just a static screenshot —
a still frame cannot show motion.

## Bringing up the desktop

- Binary + launcher (persistent, survives restarts; `/tmp` is wiped):
  `/home/agent/.opencode/desktop/<version>/opencode` and
  `launch-desktop.sh [version]` (ensures Xvfb `:99`, execs with `DISPLAY=:99`).
  It connects to the running service automatically. Re-extract from the .deb if
  missing.
- The repo wrapper is `scripts/desktop.sh` (run from the repo root):
  - default = normal load (pointer focus intact);
  - `--dismiss` sends Tab → Return — the reliable trust-dialog dismissal (see
    below);
  - `--dev` passes `--plugin-dir` + `--plugin-hot`, but the modal STILL appears
    and the dev tier breaks pointer focus globally — not useful here;
  - `--stop` kills the instance.
- **Launch detached** so it survives the tool timeout:
  `setsid nohup ./scripts/desktop.sh … &`. A plain background + timeout kills it
  (exit 143).
- **Don't leave the desktop running when not testing** (it burns CPU). Stop it
  with `./scripts/desktop.sh --stop` when the validation pass is over.

## Driving it (screen control)

The desktop lives on Xvfb `:99`. Drive it with **scrot** (capture) and
**xdotool** (input) — *not* the `computer-use` MCP backend, which is a separate
headless Wayland surface and does not see `:99`.

- Screen: **1600×1000**; **no window manager**. The window opens at
  **800×600 at (0,0)** (top-left) — *not* centered or maximized — so the right
  and bottom of the screen are black border. Clicks there land on the black root
  window and do nothing (this silently swallowed clicks during validation).
- **Fill the screen before clicking** (removes the borders, makes the whole
  screen live): `DISPLAY=:99 xdotool search --name "OpenCode"` lists the wids
  (there are two, both `OpenCode`), then `DISPLAY=:99 xdotool windowsize <wid>
  1600 1000` for each. The app re-lays out to fill; the screen stays 1600×1000.
  Re-run after every launch/restart (the resize is runtime-only, not persisted).
- The `read` tool downscales the PNG (~800×500): **read-coords × 2 = real screen
  coords**. Derive click coordinates from a fresh screenshot every time — the
  layout shifts slightly after each reload. When a click misses, measure the
  target with PIL on the full-res PNG (scan for the control's fill/text pixels)
  instead of re-estimating from the downscaled view.
- Capture: `DISPLAY=:99 scrot /tmp/opencode/out.png`.
- Click: `DISPLAY=:99 xdotool mousemove X Y click 1`.
- Key: `DISPLAY=:99 xdotool key --clearmodifiers <key>` (e.g. `Tab`, `Return`,
  `ctrl+k`).
- A floating "Use your voice / Hex" promo popup may obstruct bottom-right
  clicks — dismiss it via its × first.

### Opening panels / overlays

- Panels open from the **command palette (`Ctrl+K`)** or the side-region **"+"**.
  Plugin commands also bind keys (stats `mod+shift+s` / `mod+shift+i`).
- Panel commands need a real session (`ctx.sessions.current()`); the draft route
  is a no-op.
- The work overlay opens from the location menu (server selector → Products /
  Plans entries), then switch screens with toolbar clicks (Itens / Visão geral /
  Configurações; List / Board / Graph). Coordinates move per reload — always
  re-derive them from a fresh screenshot.

### The trust dialog

After **every plugin file edit** the desktop re-prompts "Enable plugin X?" (the
trust hash covers the whole plugin file set). `policies plugin.use allow` does
NOT suppress it. Dismiss reliably with **Tab → Return**: the dialog autofocuses
"Not now", Tab lands on "Enable", and Return enables it. (`--plugin-dir` / dev
tier exists only on desktop ≥ 2.6.4 and breaks pointer focus — avoid it.)

## Capturing evidence

- **Static:** `scrot` a PNG, then read it. Crop/zoom with ffmpeg to inspect a
  region: `ffmpeg -y -i in.png -vf "crop=w:h:x:y,scale=W:H:flags=neighbor" out.png`.
- **Measure:** analyze pixels with PIL to *prove* a behavior instead of eyeballing
  it — e.g. count pixels of a color to verify a hover wash lit (a
  `status-warning` token → count orange pixels), a text highlight turned accent,
  or column widths (scan a row for fill runs). This is how hover/layout
  regressions are proven.
- **Compare A/B:** to show what a change actually did, capture before/after and
  diff the two frames.

## Recording video (animated interactions)

Animated UI (sliding chart, drag & drop, pan/zoom, transitions) must have
**video evidence**.

- Record the full screen on `:99`:
  `DISPLAY=:99 ffmpeg -y -f x11grab -video_size 1600x1000 -i :99 -r 15 -t <seconds> out.mp4`
  (full screen 1600×1000 @ 15 fps; crop a region with `-vf crop=w:h:x:y`; use
  `-r 30` for fast cadences).
- To measure the update rate, do a frame-diff with a magnitude threshold (count
  pixels whose |diff| > 16 between consecutive frames): anti-aliasing shimmer
  per frame does NOT count as an update — only structural steps do.
- Drive the interaction (xdotool hold-drag, scroll, keys) in the **same shell
  call** as the ffmpeg start, so the gesture and the recording line up.

## Gotchas

- `gui/*.js` **hot-reload** into a running desktop (no rebuild needed); the
  plugin **server** half (`index.ts` / `src/**`) requires a service restart.
  `gui/*.js` is NOT typechecked — validate syntax with `node --check`.
- Pointer-focus poisons: a `row` + fill as a direct child of a col with fill
  kills pointer-focus (2.6.1); a `view.Memo` wrap kills it (2.6.4); the dev tier
  kills focus globally. Avoid these shapes.
- Invalid color tokens (e.g. `"warning"` instead of `"status-warning"`) make the
  host silently drop the node — use only valid SemanticTokens.
- Coordinates shift per reload — always re-derive click targets from a fresh
  screenshot.