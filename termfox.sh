#!/bin/sh
# TermFox — запуск нативного Linux Firefox с отдельным профилем TermFox.
# Работает и из папки репозитория (runtime/ должен быть скачан install.sh),
# и из установленной копии (~/.local/share/termfox).
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$(readlink -f -- "$0")")" && pwd)
PROFILE=${TERMFOX_PROFILE:-"$DIR/profile"}

if [ ! -x "$DIR/runtime/firefox" ]; then
  echo "TermFox: не найден $DIR/runtime/firefox" >&2
  echo "Запустите ./install.sh — он скачает официальный Firefox." >&2
  exit 1
fi

exec "$DIR/runtime/firefox" -profile "$PROFILE" "$@"
