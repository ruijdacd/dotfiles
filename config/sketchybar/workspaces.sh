#!/bin/bash
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
active=$(dinky list-workspaces --focused 2>/dev/null) || active=''
icons=''
if [[ $active =~ ^[1-5]$ ]]; then
  while IFS= read -r app; do
    case "$app" in
      Helium|Delta|Slack|Telegram|Discord|Figma|Linear|Finder|Safari|Xcode) glyph=$(printf '%s' "$app" | tr '[:upper:]' '[:lower:]') ;;
      Zed*) glyph=zed ;;
      Nimbra) glyph=mail ;;
      'Google Chrome') glyph=google_chrome ;;
      Zen*|Twilight) glyph=zen_browser ;;
      Rex*|'') continue ;;
      *) glyph=default ;;
    esac
    icons="$icons :$glyph:"
  done < <(dinky list-windows --workspace "$active" --format '%{app-name}' | awk '!seen[$0]++')
fi
args=()
for n in 1 2 3 4 5; do
  args+=(--set "dots.$n")
  if [[ $n = "$active" ]]; then
    args+=(background.drawing=on background.color=0xffffcca7 label.color=0xff231b19 icon.color=0xff231b19)
    if [[ -n $icons ]]; then
      args+=(icon="$icons" icon.drawing=on icon.padding_left=6)
    else
      args+=(icon.drawing=off)
    fi
  else
    args+=(background.drawing=off icon.drawing=off label.color=0xffc8c6d0)
  fi
done
sketchybar "${args[@]}"
