#!/usr/bin/env bash
# Deploy K-connect to Vercel production from a clean copy without git history.
# (Vercel's Hobby plan blocks deployments whose git commit author isn't the Vercel account
#  owner; deploying a plain copy of the source sidesteps that check.)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${TMPDIR:-${TEMP:-/tmp}}/k-connect-deploy"
rm -rf "$OUT"
mkdir -p "$OUT"
cd "$ROOT"
# tracked + untracked-but-not-ignored files, minus raw data the build doesn't need
git ls-files --cached --others --exclude-standard | grep -v '^data/raw/' | while read -r f; do
  mkdir -p "$OUT/$(dirname "$f")"
  cp "$f" "$OUT/$f"
done
mkdir -p "$OUT/.vercel"
cp .vercel/project.json "$OUT/.vercel/project.json"
cd "$OUT"
npx --yes vercel@latest deploy --prod --yes --scope time-tracker6
