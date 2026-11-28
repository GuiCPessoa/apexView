#!/bin/bash
# Liga a publicação automática dos dados no macOS (agendador launchd, a cada 30 min).
#
#   ./install_auto_publish.sh             instala ou atualiza
#   ./install_auto_publish.sh --uninstall desliga (mantém a pasta de publicação)
#
# Cria a pasta de publicação ao lado do projeto (apexView-publish), um checkout só da
# automação em origin/main, que usa o .venv e o cache do FastF1 da pasta principal.
# Log: ~/Library/Logs/apexView/auto_publish.log
set -euo pipefail

LABEL="com.apexview.autopublish"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$HOME/Library/Logs/apexView"
DOMAIN="gui/$(id -u)"

HERE="$(cd "$(dirname "$0")" && pwd)"
MAIN="$(cd "$(git -C "$HERE" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
PUBLISH="${APEXVIEW_PUBLISH_DIR:-$(dirname "$MAIN")/$(basename "$MAIN")-publish}"
PY="$MAIN/pipeline/.venv/bin/python"

if [[ "${1:-}" == "--uninstall" ]]; then
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "Publicação automática desligada. A pasta $PUBLISH continua lá."
  echo "Para apagar: git -C \"$MAIN\" worktree remove \"$PUBLISH\""
  exit 0
fi

[[ -x "$PY" ]] || { echo "Falta o ambiente do pipeline em $MAIN/pipeline/.venv (ver INICIO.md)"; exit 1; }

git -C "$MAIN" fetch -q origin main
if [[ ! -d "$PUBLISH" ]]; then
  git -C "$MAIN" worktree add -q --detach "$PUBLISH" origin/main
  echo "Pasta de publicação criada: $PUBLISH"
fi
[[ -f "$PUBLISH/pipeline/auto_publish.py" ]] || git -C "$PUBLISH" checkout -q --detach origin/main
[[ -f "$PUBLISH/pipeline/auto_publish.py" ]] || {
  echo "origin/main ainda não tem pipeline/auto_publish.py: suba a automação para o main primeiro."
  exit 1
}
# mesmo cache do FastF1 da pasta principal (não baixa tudo de novo)
mkdir -p "$MAIN/pipeline/cache"
[[ -e "$PUBLISH/pipeline/cache" ]] || ln -s "$MAIN/pipeline/cache" "$PUBLISH/pipeline/cache"

mkdir -p "$LOG_DIR" "$(dirname "$PLIST")"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$PY</string>
    <string>$PUBLISH/pipeline/auto_publish.py</string>
  </array>
  <key>WorkingDirectory</key><string>$PUBLISH/pipeline</string>
  <key>StartInterval</key><integer>1800</integer>
  <key>RunAtLoad</key><true/>
  <key>LowPriorityIO</key><true/>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin</string>
    <key>PYTHONUNBUFFERED</key><string>1</string>
  </dict>
  <key>StandardOutPath</key><string>$LOG_DIR/auto_publish.log</string>
  <key>StandardErrorPath</key><string>$LOG_DIR/auto_publish.log</string>
</dict>
</plist>
EOF

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
launchctl bootstrap "$DOMAIN" "$PLIST"
echo "Publicação automática ligada (a cada 30 min, com o Mac acordado)."
echo "Log: tail -f \"$LOG_DIR/auto_publish.log\""
