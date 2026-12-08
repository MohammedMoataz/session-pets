# ── Session pets: share context use and usage limits with the desktop pets ────
# (~/work/session-pets; the pets show a fuel gauge and warn near the limits)
if [ -d "$HOME/.claude/pets" ]; then
  (
    d="$HOME/.claude/pets/meters"; mkdir -p "$d"
    m=$(printf '%s' "$input" | jq -c '{session: .session_id, ctx: .context_window.used_percentage,
        r5: .rate_limits.five_hour.used_percentage, r5at: .rate_limits.five_hour.resets_at,
        r7: .rate_limits.seven_day.used_percentage, r7at: .rate_limits.seven_day.resets_at, at: now}' 2>/dev/null)
    sid=$(printf '%s' "$m" | jq -r '.session // empty' 2>/dev/null | tr -cd 'A-Za-z0-9_-')
    [ -n "$sid" ] && printf '%s\n' "$m" > "$d/.$sid.$$" && mv -f "$d/.$sid.$$" "$d/$sid.json"
  ) 2>/dev/null &
fi
