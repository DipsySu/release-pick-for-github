#!/usr/bin/env bash
# Check the actual files to be published from the repository root on GitHub Actions.
set -euo pipefail
dir=${1:?Expected a build directory}
cmp LICENSE "$dir/LICENSE.txt"
cmp LICENSES/CC-BY-4.0.txt "$dir/CC-BY-4.0.txt"
cmp TRADEMARKS.md "$dir/TRADEMARKS.md"
cmp public/uqr.LICENSE.txt "$dir/uqr.LICENSE.txt"
cmp public/icons.LICENSE.txt "$dir/icons.LICENSE.txt"
{
  cat NOTICE.txt
  printf '\nSource code for this build\nhttps://github.com/%s/tree/%s\n' "$GITHUB_REPOSITORY" "$GITHUB_SHA"
} | cmp - "$dir/NOTICE.txt"
