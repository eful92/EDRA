#!/usr/bin/env bash
# EDRA deploy script — sync build artifacts dari web/dist/ ke root untuk GitHub Pages
# PENTING: 404.html harus selalu sync dengan index.html agar deep-link tidak gagal
# (GitHub Pages serve 404.html kalau path tidak match; SPA HashRouter butuh ini jadi
# copy index yang valid supaya JS bundle terbaru ikut dimuat).
#
# Usage:
#   cd /path/to/edra
#   ./scripts/deploy.sh "commit message"

set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Build frontend..."
cd web && npm run build && cd ..

echo "==> Sync assets ke root..."
rm -rf assets/
cp -r web/dist/assets ./
cp web/dist/index.html ./index.html

echo "==> Sync 404.html dengan index.html terbaru..."
cp index.html 404.html

echo "==> Git status:"
git status --short | head -10

MSG="${1:-deploy: build artifacts sync}"
echo "==> Commit: $MSG"
git add -A
git commit -m "$MSG"

echo "==> Push ke origin..."
git push origin main

echo ""
echo "✓ Deploy selesai. GitHub Pages redeploy dalam 1-2 menit."
echo "  Live: https://eful92.github.io/EDRA/"
