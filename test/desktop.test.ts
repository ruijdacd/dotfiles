import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

// Stand in for the two menu programs. Never send commands to running apps.
function refresh(active: string, windows: string) {
  const plugin = resolve(import.meta.dirname, '../config/sketchybar/workspaces.sh')
  const result = spawnSync(
    '/bin/bash',
    [
      '-c',
      `
    dinky() {
      case "$1" in
        list-workspaces) printf '%s' "$ACTIVE" ;;
        list-windows) printf '%s' "$WINDOWS" ;;
        *) return 1 ;;
      esac
    }
    sketchybar() { printf '%s\\n' "$@"; }
    source "$1"
  `,
      'test',
      plugin,
    ],
    { encoding: 'utf8', env: { ACTIVE: active, WINDOWS: windows, PATH: '/usr/bin:/bin' } },
  )
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

test('hybrid island only expands the active number, deduplicates apps and ignores Rex', () => {
  const bar = refresh('1', 'Helium\nDelta\nHelium\nZed Preview\nRex\n')
  assert.match(bar, /icon= :helium: :delta: :zed:\n/)
  assert.equal(bar.match(/icon.drawing=on/g)?.length, 1)
  assert.equal(bar.match(/icon.drawing=off/g)?.length, 4)
})

test('an empty or unavailable workspace clears old icons', () => {
  for (const id of ['5', '']) {
    const bar = refresh(id, '')
    assert.equal(bar.match(/icon.drawing=off/g)?.length, 5)
    assert.equal(bar.includes('background.drawing=on'), id === '5')
  }
})
