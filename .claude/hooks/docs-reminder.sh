#!/usr/bin/env bash
# PostToolUse (Write|Edit): remind Claude of the CLAUDE.md doc-sync rules.
set -u
input=$(cat)
f=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty' <<<"$input")
[ -n "$f" ] || exit 0
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"
rel=${f#"$root"/}

msg=""
case "$rel" in
  *.entity.ts)
    msg="You edited an entity ($rel). Before committing run \`pnpm run docs:model\` (and \`pnpm run docs:map\` if a module was added) and include the diff." ;;
  apps/api/src/modules/*/*.module.ts|apps/dashboard/src/app/features/*|apps/pwa/src/app/features/*)
    # Only for a module/feature folder that git does not know yet (i.e. a new one).
    if [[ "$rel" == apps/api/* ]]; then dir=$(cut -d/ -f1-5 <<<"$rel"); else dir=$(cut -d/ -f1-6 <<<"$rel"); fi
    if [ -z "$(git -C "$root" ls-files -- "$dir" | head -1)" ]; then
      msg="New module/feature folder ($dir). Before committing run \`pnpm run docs:map\` (and \`pnpm run docs:model\` if entities changed); if it is user-visible, update docs/manual/."
    fi ;;
esac
[ -n "$msg" ] || exit 0
jq -n --arg m "$msg" '{hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:$m}}'
