#!/usr/bin/env bash
# Launch / control the OpenCode desktop (Rune GUI) on Xvfb :99 around the
# plugin trust modal ('Enable plugin X?'). Mechanics: notes #401 (trust is
# per-plugin file-set sha; FilesChanged re-prompts; 2.6.4 has --plugin-dir)
# and #399 (dev tier breaks pointer focus in plugin ui.field globally).
#
# Modes:
#   (default)   normal load — pointer focus intact. The trust modal can
#               appear at boot and after every plugin edit; dismiss it with
#               Tab → Return (autofocus is 'Not now'; Tab lands on 'Enable')
#               or `--dismiss` below.
#   --dev       dev tier: --plugin-dir + --plugin-hot → Trust::NotNeeded,
#               the modal never appears. Caveat: dev tier breaks pointer
#               focus in plugin ui.field (#399/#405) — visual validation
#               only; focus work must validate on normal load.
#   --dismiss   send Tab → Return once (dismiss a modal that is up now).
#   --stop      kill the running desktop instance (Xvfb stays up).
#
# Env overrides: DESKTOP_VERSION (default 2.6.4), DESKTOP_DIR (default
# /home/agent/.opencode/desktop), PLUGINS_DIR (default ~/.config/opencode/plugins).
set -euo pipefail

MODE="${1:-}"
VER="${DESKTOP_VERSION:-2.6.4}"
DIR="${DESKTOP_DIR:-/home/agent/.opencode/desktop}"
BIN="$DIR/$VER/opencode"
PLUGINS="${PLUGINS_DIR:-$HOME/.config/opencode/plugins}"
export DISPLAY="${DISPLAY:-:99}"

case "$MODE" in
    --dismiss)
        # The dialog autofocuses 'Not now'; Tab moves to 'Enable', Return
        # clicks it. More reliable than clicking by coordinates (coords only
        # via pixel scan). Re-run while a modal is up.
        xdotool key --clearmodifiers Tab Return
        echo "sent Tab → Return (trust dialog dismiss)"
        exit 0
        ;;
    --stop)
        pkill -f "^$DIR/$VER/opencode" && echo "desktop stopped" || echo "no desktop running"
        exit 0
        ;;
esac

if [ ! -x "$BIN" ]; then
    echo "missing desktop binary: $BIN" >&2
    exit 1
fi
if ! xdpyinfo -display "$DISPLAY" >/dev/null 2>&1; then
    if command -v Xvfb >/dev/null; then
        Xvfb "$DISPLAY" -screen 0 1600x1000x24 -ac -nolisten tcp >/dev/null 2>&1 &
        sleep 1
    else
        echo "Xvfb not installed; install xvfb first" >&2
        exit 1
    fi
fi

if [ "$MODE" = "--dev" ]; then
    # Dev tier: no trust prompt, hot reload; pointer focus is broken (#399).
    echo "launching $BIN on DISPLAY=$DISPLAY (dev tier: --plugin-dir --plugin-hot, no trust modal)"
    exec "$BIN" --plugin-dir "$PLUGINS" --plugin-hot
fi

echo "launching $BIN on DISPLAY=$DISPLAY (normal load; trust modal may appear — dismiss with: $0 --dismiss)"
exec "$BIN"