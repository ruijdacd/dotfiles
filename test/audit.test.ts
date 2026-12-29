import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { defaults, vite } from '../src/catalog.ts'
import { adopt, fileState, type Paths } from '../src/files.ts'
import { plan } from '../src/plan.ts'
import { inventory } from '../src/inventory.ts'

function fixture(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'dots fixtures '))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const prefix = join(home, 'brew')
  const apps = join(home, 'Applications')
  const paths: Paths = {
    home,
    prefix,
    apps,
    root: resolve(import.meta.dirname, '..'),
    searchPath: ['outside', 'other', 'brew/bin', 'outside'].map((dir) => join(home, dir)),
  }
  mkdirSync(apps)
  function put(file: string, contents = '#!/bin/sh\nexit 99\n') {
    const path = join(home, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, contents, { mode: 0o700 })
    return path
  }
  put('brew/bin/brew')
  const inspect = (...ids: string[]) =>
    plan(paths, { ...defaults('work'), desktop: 'none', ids }, () => undefined)
  return { paths, put, inspect }
}

test('external tools and aliases do not cause duplicate installs or change Vite+ settings', (t) => {
  const { inspect, put, paths } = fixture(t)
  for (const name of ['git', 'opencode', 'codex', 'vp', 'kubectl', 'rg']) put(`outside/${name}`)
  mkdirSync(join(paths.home, 'other'))
  symlinkSync('../outside/kubectl', join(paths.home, 'other/kubectl'))
  const result = inspect('git', 'opencode', 'codex', vite, 'kubernetes-cli', 'ripgrep')
  assert.equal(result.external.length, 6)
  assert.equal(result.review.length, 0)
  assert(!result.actions.some((a) => 'command' in a))
})

test('different executables are conflicts, including a shadowed managed command', (t) => {
  const { inspect, put } = fixture(t)
  put('outside/codex')
  put('other/codex')
  put('outside/vp')
  put('brew/bin/vp')
  put('brew/opt/vp/receipt')
  const result = inspect('codex', vite)
  assert.equal(result.review.length, 2)
  assert(!result.actions.some((a) => 'command' in a))
})

test('app detection and discovery use the same case-insensitive aliases', (t) => {
  const { paths, inspect } = fixture(t)
  for (const name of ['osaurus.app', 'ZEN TWILIGHT.app', 'Other.app']) mkdirSync(join(paths.apps, name))
  assert.deepEqual(inventory(paths, () => undefined).unmanaged(), ['Other.app'])
  assert.equal(inspect('osaurus', 'zen@twilight').external.length, 2)
})

test('matching Zed JSONC is backed up before linking; apply does not adopt', (t) => {
  const { paths, put, inspect } = fixture(t)
  const target = '.config/zed/snippets/snippets.json'
  const original =
    '// keep this comment\n' +
    readFileSync(join(paths.root, 'config/zed/snippets/snippets.json'), 'utf8').trim().replace(/}$/, ',}')
  put(target, original)
  const result = inspect('zed@preview')
  assert.equal(result.adoptable.length, 1)
  const [link] = result.adoptable
  assert(!result.actions.some((a) => 'link' in a && a.link.target === link.target))
  assert(!existsSync(join(paths.home, '.local/state')))
  const backup = adopt(paths, link)
  assert.equal(readFileSync(backup, 'utf8'), original)
  assert.equal(lstatSync(dirname(backup)).mode & 0o777, 0o700)
  assert.equal(readlinkSync(link.target), link.source)
  assert.equal(inspect('zed@preview').adoptable.length, 0)
  assert.throws(() => adopt(paths, link))
})

test('adoption rejects changed files, invalid JSON and symlinks', (t) => {
  const { paths, put, inspect } = fixture(t)
  const target = '.config/zed/settings.json'
  const original = readFileSync(join(paths.root, 'config/zed/settings.json'), 'utf8')
  put(target, original)
  const [link] = inspect('zed@preview').adoptable
  for (const value of [
    '{',
    original + ' invalid',
    JSON.stringify({ ...JSON.parse(original), tab_size: 12 }),
  ]) {
    put(target, value)
    assert.throws(() => adopt(paths, link))
    assert.equal(readFileSync(link.target, 'utf8'), value)
    assert.equal(fileState(paths.home, link), 'conflict')
  }
  rmSync(link.target)
  symlinkSync('missing', link.target)
  assert.throws(() => adopt(paths, link))
  assert.equal(readlinkSync(link.target), 'missing')
  assert(!existsSync(join(paths.home, '.local/state')))
})

test('a failed backup cannot remove the source or follow a redirected state directory', (t) => {
  const { paths, put, inspect } = fixture(t)
  put('.config/starship.toml', readFileSync(join(paths.root, 'config/starship.toml'), 'utf8'))
  const [link] = inspect('starship').adoptable
  mkdirSync(join(paths.home, '.local'))
  symlinkSync(paths.apps, join(paths.home, '.local/state'))
  assert.throws(() => adopt(paths, link))
  assert(lstatSync(link.target).isFile())
  assert.deepEqual(readdirSync(paths.apps), [])
})

test('a cask-linked executable can live outside the Homebrew prefix', (t) => {
  const { paths, put, inspect } = fixture(t)
  const target = put('outside/session-manager-plugin')
  symlinkSync(target, join(paths.prefix, 'bin/session-manager-plugin'))
  mkdirSync(join(paths.prefix, 'Caskroom/session-manager-plugin'), { recursive: true })
  assert.deepEqual(inspect('session-manager-plugin').ready, ['AWS Session Manager'])
})

test('selection cannot adopt JSON containing a duplicate key, or a partial document', (t) => {
  const { paths, put, inspect } = fixture(t)
  const original = readFileSync(join(paths.root, 'config/zed/snippets/snippets.json'), 'utf8')
  put('.config/zed/snippets/snippets.json', original.replace('{', '{"Log": {},'))
  assert.equal(inspect('zed@preview').adoptable.length, 0)
})

test('a conflicting mise cannot execute runtime setup', (t) => {
  const { put, inspect } = fixture(t)
  put('outside/mise')
  put('brew/bin/mise')
  put('brew/opt/mise/receipt')
  const result = inspect('mise', 'uv')
  assert(result.review.some((x) => x.includes('multiple commands')))
  assert(!result.actions.some((a) => 'command' in a && a.command[0].endsWith('/mise')))
})

test('only executable files in absolute directories count', (t) => {
  const { put, inspect, paths } = fixture(t)
  const target = join(paths.home, 'outside/git')
  put('outside/readme')
  writeFileSync(target, 'not executable', { mode: 0o600 })
  paths.searchPath?.push('relative')
  assert(inspect('git').actions.some((a) => 'command' in a && a.command.at(-1) === 'git'))
})

test('installed tools outside PATH need review, not another install', (t) => {
  const { put, inspect, paths } = fixture(t)
  put('.opencode/bin/opencode')
  put('brew/opt/vp/receipt')
  const vp = put('brew/bin/vp')
  mkdirSync(join(paths.home, '.vite-plus/bin'), { recursive: true })
  symlinkSync(vp, join(paths.home, '.vite-plus/bin/vp'))
  const result = inspect('opencode', vite)
  assert.deepEqual(result.review, ['opencode: installed but not on PATH.'])
  assert(!result.actions.some((a) => 'command' in a))
  paths.searchPath?.push(join(paths.home, '.opencode/bin'))
  assert.deepEqual(inspect('opencode', vite).review, [])
  paths.searchPath = []
  assert.deepEqual(inspect(vite).review, ['vp: installed but not on PATH.'])
})

test('Zed can keep private top-level settings when all portable values match', (t) => {
  const { paths, put, inspect } = fixture(t)
  const source = join(paths.root, 'config/zed/settings.json')
  const portable = JSON.parse(readFileSync(source, 'utf8'))
  const file = '.config/zed/settings.json'
  const local = { ...portable, local: true }
  const target = put(file, '// local only\n' + JSON.stringify(local))
  const result = inspect('zed@preview')
  assert.deepEqual(result.review, [])
  assert(result.external.some((s) => s.includes(file)))
  assert.equal(result.adoptable.length, 0)
  assert.throws(() => adopt(paths, { source, target }))
  put(file, JSON.stringify({ ...local, tab_size: 12 }))
  assert.equal(inspect('zed@preview').review.length, 1)
  put(file, JSON.stringify({ ...local, tab_size: undefined }))
  assert.equal(inspect('zed@preview').review.length, 1)
})
