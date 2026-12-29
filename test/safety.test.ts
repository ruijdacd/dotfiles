import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { apply } from '../src/host.ts'
import { plan } from '../src/plan.ts'
import { defaults } from '../src/catalog.ts'

test('execution passes literal arguments and stops at the first failed command', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dots-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const mock = join(root, 'command with spaces')
  writeFileSync(mock, '#!/bin/sh\nprintf "%s\\n" "$1" >> calls\nexit "$2"\n', { mode: 0o700 })
  const paths = { root, home: root, apps: root, prefix: root }
  assert.throws(
    () =>
      apply(paths, [
        { label: 'first', command: [mock, 'a b; $HOME', '0'] },
        { label: 'second', command: [mock, 'failure', '1'] },
        { label: 'third', command: [mock, 'never', '0'] },
      ]),
    /second failed/,
  )
  assert.equal(readFileSync(join(root, 'calls'), 'utf8'), 'a b; $HOME\nfailure\n')
})

test('a conflicting Git pager cannot be activated by a new Git config link', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'dots-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  mkdirSync(join(home, '.local/bin'), { recursive: true })
  writeFileSync(join(home, '.local/bin/dots-git-pager'), 'existing')
  const paths = { home, root: resolve(import.meta.dirname, '..'), apps: home, prefix: home }
  const result = plan(paths, defaults('personal'), () => undefined)
  assert(!result.actions.some((a) => 'link' in a && a.link.target.endsWith('/git/config')))
  assert(result.review.some((x) => x.includes('pager conflict')))
})
