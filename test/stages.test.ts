import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, type TestContext } from 'node:test'
import { defaults, type Selection } from '../src/catalog.ts'
import { plan } from '../src/plan.ts'
import { selectionChanges } from '../src/selection.ts'
import { parseStage, stages, type Stage } from '../src/stages.ts'

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'dots-stages-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const paths = {
    home: join(dir, 'home'),
    apps: join(dir, 'Applications'),
    prefix: join(dir, 'brew'),
    root: resolve(import.meta.dirname, '..'),
  }
  mkdirSync(paths.home)
  mkdirSync(paths.apps)
  mkdirSync(join(paths.prefix, 'bin'), { recursive: true })
  writeFileSync(join(paths.prefix, 'bin/brew'), '')
  const selection: Selection = { ...defaults('work'), yarn: true }
  selection.ids.push('mas', 'capso', 'karabiner-elements', 'felixkratz/formulae/borders')
  const preview = (stage?: Stage) => plan(paths, selection, () => undefined, stage)
  return { paths, preview }
}

test('each planned action belongs to exactly one stage', (t) => {
  const { paths, preview } = fixture(t)
  const sorted = (stage?: Stage) =>
    preview(stage)
      .actions.map((a) => JSON.stringify(a))
      .sort()
  assert.deepEqual(stages.flatMap(sorted).sort(), sorted())
  assert.deepEqual(readdirSync(paths.home), [])
})

test('packages can install Fish and Rex without configuring the shell, desktop or runtimes', (t) => {
  const { preview } = fixture(t)
  const packages = preview('packages')
  assert(packages.actions.every((a) => 'command' in a && /\/(brew|mas)$/.test(a.command[0])))
  const names = packages.actions.map((a) => a.label)
  for (const name of ['Install Rex', 'Install fish', 'Install Capso']) assert(names.includes(name))
  for (const name of ['Install Spaceman', 'Install mise', 'Install Vite+']) assert(!names.includes(name))
  assert(!preview('shell').actions.some((a) => 'command' in a && a.command[0].endsWith('brew')))
  assert(preview('shell').actions.some((a) => 'link' in a && a.link.target.endsWith('/bin/dots')))
})

test('runtimes keep prerequisites, mise config and setup commands together in order', (t) => {
  const { preview } = fixture(t)
  const actions = preview('runtimes').actions
  const labels = actions.map((a) => a.label)
  const link = labels.indexOf('Link ~/.config/mise/conf.d/dots-yarn.toml')
  const install = labels.findIndex((x) => x.includes('mise tools') && x.includes('yarn'))
  assert(labels.indexOf('Install mise') >= 0 && labels.indexOf('Install mise') < link)
  assert(link < install)
  assert(!actions.some((a) => 'command' in a && a.command.includes('poetry')))
  assert(labels.includes('Prefer mise over Vite+ shims'))
  assert(labels.includes('Set up stable Rust'))
  assert(actions.every((a) => !('link' in a) || a.link.target.includes('/mise/')))
})

test('editor and git only link their files; desktop is independent and does not start apps', (t) => {
  const { paths, preview } = fixture(t)
  mkdirSync(join(paths.home, '.config/zed'), { recursive: true })
  writeFileSync(join(paths.home, '.config/zed/settings.json'), '{"local":true}')
  const editor = preview('editor')
  assert.equal(editor.review.length, 1)
  assert.equal(editor.actions.length, 2)
  assert(editor.actions.every((a) => 'link' in a && a.link.target.includes('/zed/')))
  const git = preview('git')
  assert.equal(git.review.length, 0)
  assert.equal(git.actions.length, 3)
  assert(git.actions.every((a) => 'link' in a && /git/.test(a.link.target)))
  const desktop = preview('desktop')
  assert.equal(desktop.review.length, 0)
  assert(desktop.actions.some((a) => a.label === 'Install Spaceman'))
  assert(desktop.actions.some((a) => a.label === 'Install JankyBorders'))
  assert.deepEqual(
    desktop.actions.flatMap((a) => ('link' in a ? [a.link.target] : [])),
    [join(paths.home, 'Library/Application Support/Spaceman/config.toml')],
  )
  assert(desktop.actions.every((a) => 'link' in a || a.command[1] === 'install'))
})

test('a mistyped, repeated or misplaced --only never falls back to the full plan', () => {
  for (const stage of stages) assert.equal(parseStage('apply', [stage]), stage)
  assert.equal(parseStage('apply'), undefined)
  for (const bad of [[''], ['all'], ['runtime'], ['git', 'desktop']])
    assert.throws(() => parseStage('apply', bad), /one stage/)
  assert.throws(() => parseStage('apps', ['git']), /one stage/)
})

test('picker recaps only selection changes and does not repeat unchanged apps', () => {
  const before = defaults('work')
  assert.deepEqual(selectionChanges(before, { ...before, ids: [...before.ids].reverse() }), [])
  assert.deepEqual(selectionChanges(before, { ...before, desktop: 'none' }), ['Desktop: spaceman → none'])
  const ids = before.ids.filter((id) => id !== 'slack').concat('capso', 'ohmyshot')
  assert.deepEqual(selectionChanges(before, { ...before, ids, yarn: true }), [
    'Yarn: on',
    'Work: - Slack',
    'Experiments: + Capso, + OhMyShot',
  ])
  const changes = selectionChanges(before, defaults('personal'))
  assert(changes.includes('Profile: work → personal'))
  assert(changes.some((line) => line.includes('more')))
})
