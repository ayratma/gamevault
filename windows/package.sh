#!/usr/bin/env bash
# GAMEVAULT Windows paketi olusturur: gamevault-windows.zip (node.exe dahil)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/gamevault-windows"
NODE_VER="${NODE_VER:-v24.24.0}"
rm -rf "$OUT"; mkdir -p "$OUT/server" "$OUT/web"
cp "$ROOT/windows/GAMEVAULT.bat" "$ROOT/windows/README.txt" "$OUT/"
cp "$ROOT/server/server.js" "$OUT/server/"
cp -r "$ROOT/server/public" "$OUT/server/public"
cp -r "$ROOT/web/." "$OUT/web/"
if [ -n "${NODE_EXE:-}" ] && [ -f "$NODE_EXE" ]; then cp "$NODE_EXE" "$OUT/node.exe"; fi
(cd "$ROOT/windows" && zip -qr "$ROOT/dist/gamevault-windows.zip" "$(basename "$OUT")" -j >/dev/null 2>&1 || true)
rm -f "$ROOT/dist/gamevault-windows.zip"
(cd "$ROOT/dist" && zip -qr gamevault-windows.zip gamevault-windows)
ls -la "$ROOT/dist/gamevault-windows.zip"
