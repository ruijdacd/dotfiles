#!/bin/sh
set -eu
revision=ac724082f4b7e33cacca2b9c6fd92a3ed1f01239
destination="$HOME/.local/share/dots/fzf.fish"
mkdir -p "$(dirname "$destination")"
tmp=$(mktemp -d "$(dirname "$destination")/fzf.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT
curl -fsSL "https://codeload.github.com/PatrickF1/fzf.fish/tar.gz/$revision" -o "$tmp/plugin.tar.gz"
(cd "$tmp" && printf '%s\n' 'd3526a5d3e23ba997f551a7262b97ca43b4f23e15fccc3ed41198195a97f22aa  plugin.tar.gz' | shasum -a 256 -c -)
tar -xzf "$tmp/plugin.tar.gz" -C "$tmp"
if [ -e "$destination" ] || [ -L "$destination" ]; then echo "Review $destination first." >&2; exit 1; fi
mv "$tmp/fzf.fish-$revision" "$destination"
