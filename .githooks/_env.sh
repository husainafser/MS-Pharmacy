# Sourced by the git hooks (not a hook itself).
# GUI tools such as GitHub Desktop start hooks with a minimal PATH, so Node is often "missing".
# This adds the usual install locations, and offers the approval check used by pre-commit and pre-push.

for dir in /opt/homebrew/bin /usr/local/bin "$HOME/.volta/bin" "$HOME/.fnm/aliases/default/bin" "$HOME/.local/share/fnm/aliases/default/bin"; do
  case ":$PATH:" in
    *":$dir:"*) ;;
    *) [ -d "$dir" ] && PATH="$PATH:$dir" ;;
  esac
done
if [ -d "$HOME/.nvm/versions/node" ]; then
  nvm_latest=$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -t. -k1.2n -k2n -k3n | tail -1)
  [ -n "$nvm_latest" ] && PATH="$PATH:$HOME/.nvm/versions/node/$nvm_latest/bin"
fi
export PATH

# Stops the hook when Node is missing. The secret scan and the guard tests need it, so we never skip them.
guard_need_node() {
  command -v node >/dev/null 2>&1 && return 0
  echo "Blocked by guardrail: Node.js was not found by this hook." >&2
  echo "Install Node 22+ in a standard place, or run the git command in a terminal." >&2
  exit 1
}

# guard_consume_approval <commit|push>
# Succeeds when .git/guard-approval holds an unexpired line for that action, and removes the line (single use).
# The file is written by `npm run guard:approve`, which only runs in a real terminal. Lines look like: push 1766060000
guard_consume_approval() {
  action="$1"
  file="$(git rev-parse --absolute-git-dir 2>/dev/null)/guard-approval"
  [ -f "$file" ] || return 1
  now=$(date +%s)
  tmp="$file.tmp.$$"
  ok=1
  : > "$tmp"
  while IFS=' ' read -r act exp; do
    [ -n "$act" ] || continue
    [ "$exp" -gt "$now" ] 2>/dev/null || continue      # drop expired or broken lines
    if [ "$act" = "$action" ] && [ "$ok" = "1" ]; then ok=0; continue; fi  # use up one matching line
    echo "$act $exp" >> "$tmp"
  done < "$file"
  if [ -s "$tmp" ]; then mv "$tmp" "$file"; else rm -f "$tmp" "$file"; fi
  return $ok
}
