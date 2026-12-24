#!/usr/bin/env bash
# Passes when the pull request's author has signed CONTRIBUTORS.md, or is the repository owner.
set -euo pipefail
author="${1:?author}"; owner="${2:?owner}"; file="${3:-CONTRIBUTORS.md}"
shopt -s nocasematch
[[ "$author" =~ ^[A-Za-z0-9-]+(\[bot\])?$ ]] || { echo "Unexpected author name."; exit 1; }
[[ "$author" == "$owner" ]] && { echo "Repository owner, no signature needed."; exit 0; }
if sed '1,/signatures below this line/d' "$file" | tr -d '\r' | grep -iqE -- "^- @${author//[/\\[}, *[^, ].*, *[0-9]"; then echo "Signed by @$author."; else
  echo "::error::@$author has not signed. Read CONTRIBUTOR_AGREEMENT.md and add a line to CONTRIBUTORS.md: - @$author, Full Name, $(date +%F)"; exit 1; fi
