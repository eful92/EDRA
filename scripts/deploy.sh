#!/usr/bin/env bash
# EDRA deploy — push ke main, GitHub Actions workflow .github/workflows/pages.yml
# otomatis build dari web/ dan deploy ke GitHub Pages.
#
# Usage:
#   ./scripts/deploy.sh "commit message"

set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Build frontend (sanity check)..."
cd web && npm run build && cd ..

echo "==> Git status:"
git status --short | head -15

MSG="${1:-chore: deploy}"
echo "==> Commit: $MSG"
git add -A
git commit -m "$MSG" || echo "(no changes to commit)"

echo "==> Push ke origin..."
git push origin main

echo ""
echo "✓ Push selesai. GitHub Actions akan build + deploy otomatis."
echo "  Monitor: https://github.com/eful92/EDRA/actions"
echo "  Live: https://eful92.github.io/EDRA/ (2-3 menit)"
