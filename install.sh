#!/usr/bin/env bash
# TermFox — установка одной командой.
#
#   ./install.sh              установить в ~/.local/share/termfox
#   ./install.sh --purge      (см. uninstall.sh)
#
# Переменные окружения:
#   TERMFOX_DIR        куда ставить (по умолчанию ~/.local/share/termfox)
#   TERMFOX_BIN_DIR    куда положить команду termfox (по умолчанию ~/.local/bin)
#   TERMFOX_LANG       язык сборки Firefox: ru, en-US, … (по умолчанию ru)
#   TERMFOX_FIREFOX_URL  свой URL архива Firefox (tar.xz)
#   TERMFOX_REPO       git-репозиторий с исходниками
set -euo pipefail

REPO_URL=${TERMFOX_REPO:-https://github.com/T1xnik/termfox.git}
PREFIX=${TERMFOX_DIR:-"$HOME/.local/share/termfox"}
BIN_DIR=${TERMFOX_BIN_DIR:-"$HOME/.local/bin"}
DATA_HOME=${XDG_DATA_HOME:-"$HOME/.local/share"}
APPS_DIR="$DATA_HOME/applications"
ICON_DIR="$DATA_HOME/icons/hicolor/256x256/apps"
LANG_CODE=${TERMFOX_LANG:-ru}
FIREFOX_URL=${TERMFOX_FIREFOX_URL:-"https://download.mozilla.org/?product=firefox-latest-ssl&os=linux64&lang=$LANG_CODE"}

log()  { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[!]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[x]\033[0m %s\n' "$*" >&2; exit 1; }

need() { command -v "$1" >/dev/null 2>&1 || die "Нужна программа «$1». Установите её и повторите."; }

download() { # url dest
  if command -v curl >/dev/null 2>&1; then
    curl -fL --retry 3 --connect-timeout 20 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -O "$2" "$1"
  else
    die "Нужен curl или wget."
  fi
}

need tar
command -v xz >/dev/null 2>&1 || die "Нужен xz (пакет xz-utils) — архив Firefox сжат в .tar.xz."

# --- исходники: из этой папки или из GitHub ---------------------------------
SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/profile/user.js" ]; then
  SRC=$SCRIPT_DIR
  log "Исходники: $SRC"
else
  log "Скачиваю исходники TermFox…"
  if command -v git >/dev/null 2>&1; then
    git clone --depth 1 "$REPO_URL" "$TMP/src"
  else
    TARBALL=${TERMFOX_TARBALL:-"${REPO_URL%.git}/archive/refs/heads/main.tar.gz"}
    download "$TARBALL" "$TMP/src.tar.gz"
    mkdir -p "$TMP/src"
    tar -xzf "$TMP/src.tar.gz" -C "$TMP/src" --strip-components=1
  fi
  SRC=$TMP/src
fi

[ -f "$SRC/profile/user.js" ] || die "Не удалось получить исходники TermFox."

# --- проверки ---------------------------------------------------------------
if pgrep -f "$PREFIX/runtime/firefox" >/dev/null 2>&1; then
  die "TermFox запущен. Закройте браузер и повторите установку."
fi

# --- Firefox ----------------------------------------------------------------
log "Скачиваю официальный Firefox ($LANG_CODE, linux-x64)…"
download "$FIREFOX_URL" "$TMP/firefox.tar.xz"

log "Распаковываю…"
mkdir -p "$TMP/ff"
tar -xJf "$TMP/firefox.tar.xz" -C "$TMP/ff" --strip-components=1
[ -x "$TMP/ff/firefox" ] || die "В архиве не найден firefox. Проверьте TERMFOX_FIREFOX_URL."

mkdir -p "$PREFIX"
rm -rf "$PREFIX/runtime.old"
if [ -d "$PREFIX/runtime" ]; then
  mv "$PREFIX/runtime" "$PREFIX/runtime.old"
fi
mv "$TMP/ff" "$PREFIX/runtime"
rm -rf "$PREFIX/runtime.old"

# fx-autoconfig: загрузчик userChromeJS живёт рядом с бинарником Firefox
cp -a "$SRC/runtime/config.js" "$PREFIX/runtime/config.js"
mkdir -p "$PREFIX/runtime/defaults/pref"
cp -a "$SRC/runtime/defaults/pref/." "$PREFIX/runtime/defaults/pref/"

# --- профиль ----------------------------------------------------------------
PROFILE_DIR=${TERMFOX_PROFILE:-"$PREFIX/profile"}
mkdir -p "$PROFILE_DIR/chrome"
cp -a "$SRC/profile/user.js" "$PROFILE_DIR/user.js"
cp -a "$SRC/profile/chrome/." "$PROFILE_DIR/chrome/"
log "Профиль: $PROFILE_DIR"

# --- запуск и ярлык ---------------------------------------------------------
install -m 755 "$SRC/termfox.sh" "$PREFIX/termfox.sh"
mkdir -p "$BIN_DIR"
ln -sfn "$PREFIX/termfox.sh" "$BIN_DIR/termfox"

mkdir -p "$APPS_DIR" "$ICON_DIR"
install -m 644 "$SRC/assets/termfox.png" "$ICON_DIR/termfox.png"
sed -e "s|@TERMFOX_BIN@|\"$PREFIX/termfox.sh\"|g" \
    -e "s|@TERMFOX_ICON@|termfox|g" \
    "$SRC/packaging/termfox.desktop" > "$APPS_DIR/termfox.desktop"
chmod 644 "$APPS_DIR/termfox.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -t "$DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

echo
log "Готово. TermFox установлен в $PREFIX"
echo "   Запуск:  termfox"
echo "   Ярлык:   меню приложений → TermFox"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) warn "$BIN_DIR нет в PATH — запускайте $PREFIX/termfox.sh или добавьте каталог в PATH." ;;
esac
