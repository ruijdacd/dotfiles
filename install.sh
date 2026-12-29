#!/bin/sh
# Prepare the CLI only. Do not apply a profile or modify startup files.
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then echo 'This setup requires macOS.' >&2; exit 1; fi
if ! xcode-select -p >/dev/null 2>&1; then echo 'Run xcode-select --install first.' >&2; exit 1; fi
if ! command -v brew >/dev/null; then echo 'Install Homebrew from https://brew.sh and add it to PATH first.' >&2; exit 1; fi
printf 'Prepare mise, Node 24 and the locked CLI dependencies? [y/N] '
read -r reply
case "$reply" in y|Y|yes) ;; *) exit 0 ;; esac
if ! command -v mise >/dev/null; then brew install mise; fi
mise install node@24
mise exec node@24 -- npm ci --ignore-scripts --no-audit --no-fund
printf '%s\n' 'Prepared. Run mise exec node@24 -- ./dots to review your Mac.'
