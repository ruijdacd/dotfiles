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
import {
  available,
  catalog,
  defaults,
  desktops,
  packages,
  parseSelection,
  type Selection,
} from '../src/catalog.ts'
import { fileState, linkMissing, links, load, save, selectionPath, type Paths } from '../src/files.ts'
import { inventory } from '../src/inventory.ts'
import { apply, diagnostics, macPreferences } from '../src/host.ts'
import { plan, type Query } from '../src/plan.ts'

function put(path: string, data = '') {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}

function fixture(t: TestContext): Paths {
  const base = mkdtempSync(join(tmpdir(), 'dots test '))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const home = join(base, 'home')
  const prefix = join(base, 'brew')
  const apps = join(base, 'Applications')
  mkdirSync(home)
  mkdirSync(apps)
  put(join(prefix, 'bin/brew'))
  return { home, prefix, apps, root: resolve(import.meta.dirname, '..') }
}

const empty: Query = () => undefined
const pick = (...ids: string[]): Selection => ({ ...defaults('personal'), desktop: 'none', ids })

test('profiles use a single catalog and only one desktop preset', () => {
  const all = [...catalog, ...Object.values(desktops).flat()]
  assert.equal(all.length, new Set(all.map((p) => p.id)).size)
  const personal = packages(defaults('personal'))
  const work = packages(defaults('work'))
  assert.equal(personal.filter((p) => p.app).length, 18)
  assert.equal(work.filter((p) => p.app).length, 26)
  for (const id of ['orbstack', 'jasonlong/tap/octodot', 'tailscale-app']) {
    assert(!available('personal').some((p) => p.id === id))
    assert(work.some((p) => p.id === id))
  }
  assert(!work.some((p) => p.id === 'opencode-desktop'))
  assert(available('work').some((p) => p.id === 'opencode-desktop'))
  assert(personal.some((p) => p.id === 'helium-browser'))
  assert(!all.some((p) => ['snug', 'helium', 'spaceman', 'mysql', 'postgresql@13', 'ghostty'].includes(p.id)))
  assert.deepEqual(packages({ ...pick(), desktop: 'spaceman' }), desktops.spaceman)
})

test('retired desktop selections use Spaceman without changing other choices or writing on read', (t) => {
  const paths = fixture(t)
  const saved = { ...pick('fish', 'mise'), profile: 'work', desktop: 'dinky', yarn: true }
  const text = JSON.stringify(saved)
  put(selectionPath(paths), text)
  const selection = load(paths)
  assert.deepEqual(selection, { ...saved, desktop: 'spaceman' })
  const desktop = plan(paths, selection, empty, 'desktop')
  assert.deepEqual(
    desktop.actions.map((a) => a.label),
    ['Install Spaceman', 'Link ~/Library/Application Support/Spaceman/config.toml'],
  )
  assert.equal(readFileSync(selectionPath(paths), 'utf8'), text)
})

test('status planning never writes to home or executes installers', (t) => {
  const paths = fixture(t)
  const result = plan(paths, load(paths), ([program, ...args]) => {
    assert.deepEqual([program, ...args], [join(paths.prefix, 'bin/mise'), 'ls', '--global', '--json'])
    return '{}'
  })
  assert(result.actions.some((a) => 'link' in a))
  assert(result.actions.some((a) => 'command' in a && a.command.includes('helium-browser')))
  assert(!result.actions.some((a) => 'command' in a && a.command.includes('uninstall')))
  assert(result.review.some((note) => note.includes('Xcode')))
  assert.deepEqual(readdirSync(paths.home), [])
})

test('selections persist locally, and invalid choices fail closed', (t) => {
  const paths = fixture(t)
  const selection = { ...defaults('work'), yarn: true }
  save(paths, selection)
  assert.deepEqual(load(paths), selection)
  assert.equal(lstatSync(selectionPath(paths)).mode & 0o777, 0o600)
  for (const bad of [
    { ids: ['orbstack'] },
    { ids: ['--force'] },
    { desktop: 'constructor' },
    { yarn: 'false' },
  ]) {
    assert.throws(() => parseSelection(JSON.stringify({ ...pick(), ...bad })))
  }
})

test('only missing files are linked; a second pass is a no-op', (t) => {
  const paths = fixture(t)
  const selection = pick('fish', 'starship', 'zed@preview')
  const result = plan(paths, selection, empty)
  const actions = result.actions.filter((a) => 'link' in a)
  assert(actions.some((a) => a.link.target.endsWith('starship.toml')))
  assert(actions.every((a) => !a.link.target.includes('30-work')))
  apply(paths, actions)
  assert(!plan(paths, selection, empty).actions.some((a) => 'link' in a))
  assert(plan(paths, pick(), empty).review.some((n) => n.includes('No longer selected')))
  assert(existsSync(join(paths.home, '.config/starship.toml')))
})

test('preserve existing files, unrelated links and dangling links, including races', (t) => {
  const paths = fixture(t)
  const link = links(paths, pick('starship')).find((l) => l.target.endsWith('starship.toml'))!
  assert.equal(fileState(paths.home, link), 'missing')
  put(link.target, 'local')
  assert.throws(() => linkMissing(paths.home, link))
  assert.equal(readFileSync(link.target, 'utf8'), 'local')
  const target = join(paths.home, '.local/bin/dots')
  mkdirSync(dirname(target), { recursive: true })
  symlinkSync('gone', target)
  const result = plan(paths, pick('starship'), empty)
  assert.equal(result.review.length, 2)
  assert.equal(readlinkSync(target), 'gone')
  assert(!result.actions.some((a) => 'link' in a))
})

test('do not follow symlinked config directories into another checkout', (t) => {
  const paths = fixture(t)
  symlinkSync(paths.apps, join(paths.home, '.config'))
  const result = plan(paths, pick('fish', 'mise'), empty)
  assert(result.review.some((n) => n.includes('unsafe parent')))
  assert(!result.actions.some((a) => 'link' in a && a.link.target.includes('.config/')))
  assert(!result.actions.some((a) => 'command' in a && a.command.includes('node')))
  assert.deepEqual(readdirSync(paths.apps), [])
})

test('detect external applications, mismatched bundles and stale casks without adoption', (t) => {
  const paths = fixture(t)
  mkdirSync(join(paths.apps, 'Zen Twilight.app'))
  mkdirSync(join(paths.apps, 'Helium.app'))
  mkdirSync(join(paths.apps, 'Unlisted.app'))
  mkdirSync(join(paths.prefix, 'Caskroom/rex-app'), { recursive: true })
  const selection = pick('zen@twilight', 'helium-browser', 'rex-app')
  const result = plan(paths, selection, () => 'wrong.bundle')
  assert.match(result.external[0], /Zen Twilight/)
  assert.equal(result.review.length, 2)
  assert(!result.actions.some((a) => 'command' in a))
  assert.equal(
    inventory(paths, () => 'net.imput.helium').detect(catalog.find((p) => p.id === 'helium-browser')!).state,
    'external',
  )
  assert.deepEqual(inventory(paths, empty).unmanaged(), ['Unlisted.app'])
})

test('work defaults protect old databases and shell links and never reinstall Poetry', (t) => {
  const paths = fixture(t)
  put(join(paths.prefix, 'var/postgresql@13/PG_VERSION'), '13')
  symlinkSync('.mac-setup/dotfiles/.zshrc', join(paths.home, '.zshrc'))
  const work = { ...defaults('work'), yarn: true }
  const result = plan(paths, work, () => '{"node":[{"installed":true}]}')
  assert(
    !result.actions.some(
      (a) => 'command' in a && (a.command.includes('postgresql@19') || a.command.includes('poetry')),
    ),
  )
  assert(result.review.some((n) => n.includes('PostgreSQL 13')))
  assert(
    result.actions.some(
      (a) =>
        'command' in a &&
        a.command.includes('go') &&
        a.command.includes('yarn') &&
        !a.command.includes('node'),
    ),
  )
  assert(result.actions.some((a) => 'link' in a && a.link.source.endsWith('30-work.fish')))
  assert(diagnostics(paths, empty).some((n) => n.includes('.zshrc')))
})

test('macOS preferences are separate from the package plan and do not change security settings', () => {
  assert.equal(macPreferences(empty).length, 4)
  assert.equal(
    macPreferences(
      ([, , , key]) => ({ AppleLocale: 'en_US@rg=ptzzzz', FXPreferredViewStyle: 'Nlsv' })[key] ?? '0',
    ).length,
    0,
  )
})

test('selection writes reject a symlinked parent', (t) => {
  const paths = fixture(t)
  symlinkSync(paths.apps, join(paths.home, '.config'))
  assert.throws(() => save(paths, defaults('personal')))
  assert.deepEqual(readdirSync(paths.apps), [])
})

test('Mac App Store and Vite+ actions follow their dependencies', (t) => {
  const paths = fixture(t)
  const result = plan(paths, pick('mas', 'xcode', 'voidzero-dev/vite-plus/vp'), empty)
  const commands = result.actions.flatMap((action) => ('command' in action ? [action.command] : []))
  assert.deepEqual(
    commands.map((c) => c.at(-1)),
    ['https://github.com/voidzero-dev/vite-plus', 'voidzero-dev/vite-plus/vp', 'mas', '497799835', 'off'],
  )
  put(join(paths.home, '.vite-plus/bin/vp'))
  const legacy = plan(paths, pick('voidzero-dev/vite-plus/vp'), empty)
  assert(!legacy.actions.some((a) => 'command' in a && a.command.includes('off')))
  assert(legacy.review.some((r) => r.includes('Vite+')))
})
