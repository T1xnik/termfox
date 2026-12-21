#!/usr/bin/env bash
# Удаление TermFox.
#   ./uninstall.sh           убрать браузер и ярлыки, профиль оставить
#   ./uninstall.sh --purge   удалить всё вместе с профилем (история, пароли, кэш)
set -euo pipefail

PREFIX=${TERMFOX_DIR:-"$HOME/.local/share/termfox"}
BIN_DIR=${TERMFOX_BIN_DIR:-"$HOME/.local/bin"}
DATA_HOME=${XDG_DATA_HOME:-"$HOME/.local/share"}
APPS_DIR="$DATA_HOME/applications"
ICON_DIR="$DATA_HOME/icons/hicolor/256x256/apps"
PROFILE_DIR=${TERMFOX_PROFILE:-"$PREFIX/profile"}

log() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[x]\033[0m %s\n' "$*" >&2; exit 1; }

PURGE=0
for arg in "$@"; do
  case "$arg" in
    --purge) PURGE=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
    *) die "Неизвестный аргумент: $arg" ;;
  esac
done

if pgrep -f "$PREFIX/runtime/firefox" >/dev/null 2>&1; then
  die "TermFox запущен. Закройте браузер и повторите."
fi

rm -f "$BIN_DIR/termfox" "$APPS_DIR/termfox.desktop" "$ICON_DIR/termfox.png"

if [ "$PURGE" -eq 1 ]; then
  rm -rf "$PREFIX" "$PROFILE_DIR"
  log "TermFox и профиль удалены."
else
  rm -rf "$PREFIX/runtime" "$PREFIX/termfox.sh"
  log "TermFox удалён. Профиль сохранён: $PROFILE_DIR"
  echo "   Удалить и его: rm -rf \"$PROFILE_DIR\""
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi
