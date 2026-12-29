#!/bin/bash
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
volume=$(osascript -e 'if output muted of (get volume settings) then return "Muted"' -e 'return (output volume of (get volume settings) as string) & "%"' 2>/dev/null || true)
network=$(scutil --nwi | awk '/Network interfaces:/ {print $3}')
battery=$(pmset -g batt | awk '/discharging/ {if (match($0, /[0-9]+%/)) print substr($0,RSTART,RLENGTH)}')
sketchybar --set dots.system label="${volume:+Vol $volume  }${network:-Offline}${battery:+  Bat $battery}"
