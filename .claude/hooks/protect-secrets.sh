#!/usr/bin/env bash
# PreToolUse (Read|Edit|Write|Bash): deny access to files that hold real credentials.
# Allowed: *.example templates. Blocked: .env, .env.<env>, .mcp.json, keys, pre tunnel scripts.
set -u
input=$(cat)
tool=$(jq -r '.tool_name' <<<"$input")

secret_re='(^|[[:space:]/"'"'"'=])(\.env(\.[A-Za-z0-9_-]+)?|\.mcp\.json|[^[:space:]]+\.(pem|key|p12)|tunnel-pre\.sh|migrate-pre-to-dev\.sh)([[:space:]"'"'"';|&)]|$)'

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

case "$tool" in
  Read|Edit|Write)
    f=$(jq -r '.tool_input.file_path // empty' <<<"$input")
    base=${f##*/}
    case "$base" in *.example) exit 0 ;; esac
    if grep -Eq "$secret_re" <<<" $base "; then
      deny "$base holds credentials; the harness blocks it. Use the matching *.example file, or ask the user for the value you need."
    fi
    ;;
  Bash)
    cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
    # Drop *.example mentions before matching so templates stay usable.
    stripped=$(sed -E 's/[^[:space:]]*\.example//g' <<<"$cmd")
    if grep -Eq "$secret_re" <<<" $stripped "; then
      deny "This command touches a credentials file (.env*, .mcp.json, keys or pre scripts), which the harness blocks. Ask the user instead."
    fi
    ;;
esac
exit 0
