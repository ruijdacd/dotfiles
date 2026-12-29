import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { catalog, packages, vite, type Package, type Selection } from './catalog.ts'
import { packageStage, type Stage } from './stages.ts'
import { inventory } from './inventory.ts'
import { fileState, links, type Link, type Paths } from './files.ts'

export type Command = [string, ...string[]]
export type Action = { label: string; command: Command } | { label: string; link: Link }
export type Plan = {
  actions: Action[]
  review: string[]
  ready: string[]
  external: string[]
  adoptable: Link[]
}
export type Query = (command: Command) => string | undefined

export function plan(paths: Paths, s: Selection, query: Query, only?: Stage): Plan {
  const include = (stage: Stage) => !only || only === stage
  const { detect } = inventory(paths, query)
  const adoptable: Link[] = []
  const external: string[] = []
  const actions: Action[] = [],
    review: string[] = [],
    ready: string[] = []
  const run = (label: string, ...command: Command) => actions.push({ label, command })
  const has = (id: string) => s.ids.includes(id)
  const brew = join(paths.prefix, 'bin/brew')
  const haveBrew = existsSync(brew)
  const selected = packages(s).filter((item) => include(packageStage(item)))
  const pending = new Set<string>()
  const conflicts = new Set<string>()
  const canUse = (binary: string) =>
    !conflicts.has(binary) && (pending.has(binary) || existsSync(join(paths.prefix, 'bin', binary)))
  const store: Package[] = []
  const pg13 = existsSync(join(paths.prefix, 'var/postgresql@13/PG_VERSION'))
  if (include('packages') && pg13)
    review.push('PostgreSQL 13 data found. Back up and plan migration before installing another server.')
  for (const item of selected) {
    const { state, detail, offPath } = detect(item)
    if (offPath) review.push(`${offPath}: installed but not on PATH.`)
    if (state === 'external') {
      external.push(detail ? `${item.name} (${detail})` : item.name)
      continue
    }
    if (state === 'managed') {
      ready.push(item.name)
      continue
    }
    if (state === 'conflict') {
      conflicts.add(item.id)
      review.push(`${item.name}: ${detail}`)
      continue
    }
    if (item.kind === 'manual') {
      review.push(`${item.name}: install manually (${item.url})`)
      continue
    }
    if (item.kind === 'mas') {
      store.push(item)
      continue
    }
    if (pg13 && item.id === 'postgresql@19') continue
    if (!haveBrew) {
      review.push(`${item.name}: Homebrew is missing`)
      continue
    }
    if (item.id === vite)
      run(
        'Add the official Vite+ tap',
        brew,
        'tap',
        'voidzero-dev/vite-plus',
        'https://github.com/voidzero-dev/vite-plus',
      )
    pending.add(item.id)
    run(`Install ${item.name}`, brew, 'install', `--${item.kind}`, item.id)
  }
  for (const item of store) {
    if (has('mas') && canUse('mas'))
      run(`Install ${item.name} from the App Store`, join(paths.prefix, 'bin/mas'), 'install', item.store!)
    else review.push(`${item.name}: install from the App Store or select mas`)
  }

  const desired = links(paths, s, only)
  const blocked = new Set<string>()
  for (const link of desired) {
    const name = link.target.slice(paths.home.length + 1)
    if (name === '.config/git/config' && blocked.has('.local/bin/dots-git-pager')) {
      review.push('Resolve the pager conflict before linking Git configuration.')
      continue
    }
    const state = fileState(paths.home, link)
    if (state === 'linked') ready.push(name)
    else if (state === 'local') external.push(`~/${name} (portable settings match)`)
    else if (state === 'matching') adoptable.push(link)
    else if (state === 'missing') actions.push({ label: `Link ~/${name}`, link })
    else {
      review.push(
        `~/${name}: ${state === 'blocked' ? 'unsafe parent or directory' : 'existing file or other link'}. Left untouched.`,
      )
      blocked.add(name)
    }
  }
  const all = links(
    paths,
    { profile: 'work', desktop: 'spaceman', yarn: true, ids: catalog.map((p) => p.id) },
    only,
  )
  for (const link of all) {
    if (!desired.some((d) => d.target === link.target) && fileState(paths.home, link) === 'linked') {
      review.push(`No longer selected: ${link.target}. Unlink manually if needed.`)
    }
  }
  if (include('shell') && ['fish', 'fzf', 'fd', 'bat'].every(has)) {
    const plugin = join(paths.home, '.local/share/dots/fzf.fish')
    if (
      !existsSync(join(plugin, 'conf.d/fzf.fish')) &&
      !existsSync(join(paths.home, '.config/fish/conf.d/fzf.fish'))
    ) {
      // The installer only unpacks files. Fish loads them when the tools are available.
      if (existsSync(plugin)) review.push(`Review incomplete Fish plugin: ${plugin}`)
      else run('Install pinned fzf.fish', join(paths.root, 'scripts/install-fzf-fish.sh'))
    }
  }
  const result = { actions, review, ready, external, adoptable }
  if (!include('runtimes')) return result

  const mise = join(paths.prefix, 'bin/mise')
  const manageRuntimes = has('mise') && canUse('mise') && !blocked.has('.config/mise/conf.d/dots.toml')
  if (has('mise') && !canUse('mise') && !conflicts.has('mise')) {
    review.push('Runtime setup requires Homebrew mise. Review the external installation first.')
  }
  if (manageRuntimes) {
    const listing = query([mise, 'ls', '--global', '--json'])
    const versions = listing ? JSON.parse(listing) : {}
    const tools = ['node', 'pnpm', 'bun', 'python']
    if (s.profile === 'work' && !blocked.has('.config/mise/conf.d/dots-go.toml')) tools.push('go')
    if (s.yarn && !blocked.has('.config/mise/conf.d/dots-yarn.toml')) tools.push('yarn')
    if (existsSync(mise) && !listing) {
      review.push('Cannot inspect mise. Check mise ls --global before installing runtimes.')
    } else {
      const missing = tools.filter(
        (tool) => !versions[tool]?.some((v: { installed: boolean }) => v.installed),
      )
      if (missing.length) run(`Install mise tools: ${missing.join(', ')}`, mise, 'install', ...missing)
    }
  }
  if (has(vite)) {
    const vp = join(paths.prefix, 'bin/vp')
    if (!existsSync(vp) && existsSync(join(paths.home, '.vite-plus/bin/vp'))) {
      review.push('Existing Vite+ install: review the shim migration in README.md before running vp env off.')
    } else if (pending.has(vite)) {
      run('Prefer mise over Vite+ shims', vp, 'env', 'off')
    }
  }
  if (has('rustup') && !conflicts.has('rustup')) {
    const local = join(paths.home, '.cargo/bin/rustup')
    const rustup = existsSync(local) ? local : join(paths.prefix, 'opt/rustup/bin/rustup')
    if (
      (pending.has('rustup') || existsSync(rustup)) &&
      !existsSync(join(paths.home, '.rustup/settings.toml'))
    )
      run('Set up stable Rust', rustup, 'default', 'stable')
  }
  return result
}
