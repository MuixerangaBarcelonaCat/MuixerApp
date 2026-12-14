#!/usr/bin/env bash
# PostToolUse (Write|Edit): format the touched file with the repo's Prettier.
# Never blocks: formatting problems are not worth stopping the agent for.
set -u
f=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty')
[ -n "$f" ] && [ -f "$f" ] || exit 0
case "$f" in
  *.ts|*.mts|*.js|*.mjs|*.html|*.css|*.scss|*.json|*.md|*.yml|*.yaml) ;;
  *) exit 0 ;;
esac
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0
pnpm exec prettier --write --log-level=warn "$f" >/dev/null 2>&1 || true
exit 0
