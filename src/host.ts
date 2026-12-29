import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { Selection } from './catalog.ts'
import { fileState, linkMissing, links, type Paths } from './files.ts'
import type { Action, Command, Query } from './plan.ts'

// Do not resolve tools relative to the project that happened to launch dots.
function environment(paths: Paths) {
  return {
    ...process.env,
    PATH: `${paths.prefix}/bin:${paths.prefix}/sbin:${paths.home}/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOMEBREW_NO_AUTO_UPDATE: '1',
    HOMEBREW_NO_ANALYTICS: '1',
    HOMEBREW_NO_INSTALL_CLEANUP: '1',
    HOMEBREW_NO_INSTALL_UPGRADE: '1',
    VP_SELF_SETUP_NO_MODIFY_PATH: '1',
    VP_PM_MANAGER: 'no',
    VP_NODE_MANAGER: 'no',
  }
}

export function reader(paths: Paths): Query {
  return ([program, ...args]) => {
    const result = spawnSync(program, args, {
      encoding: 'utf8',
      cwd: paths.home,
      timeout: 15000,
      env: { ...environment(paths), MISE_OFFLINE: '1', GIT_OPTIONAL_LOCKS: '0' },
    })
    return result.status === 0 ? result.stdout.trim() : undefined
  }
}

export function apply(paths: Paths, actions: Action[]) {
  for (const action of actions) {
    if ('link' in action) {
      linkMissing(paths.home, action.link)
      continue
    }
    const [program, ...args] = action.command
    const result = spawnSync(program, args, { cwd: paths.home, env: environment(paths), stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0)
      throw new Error(`${action.label} failed. Check the output and run dots status before retrying.`)
  }
}

export function diff(paths: Paths, s: Selection) {
  // A linked file is the repository file. Compare it with HEAD, not itself.
  const tracked = spawnSync(
    '/usr/bin/git',
    ['--no-optional-locks', '--no-pager', '-C', paths.root, 'diff', '--no-ext-diff', 'HEAD', '--', 'config'],
    { stdio: 'inherit' },
  )
  if (tracked.status !== 0) throw new Error('Could not compare repository configuration with HEAD.')
  for (const link of links(paths, s)) {
    if (fileState(paths.home, link) !== 'conflict') continue
    if (!lstatSync(link.target).isFile()) {
      console.log(`Other link: ${link.target} → ${readlinkSync(link.target)}`)
      continue
    }
    const result = spawnSync('/usr/bin/diff', ['-u', link.target, link.source], { stdio: 'inherit' })
    if (result.status === 0) console.log(`Identical copy: ${link.target}`)
    if (result.status !== 0 && result.status !== 1) throw new Error(`Cannot compare ${link.target}`)
  }
}

export function diagnostics(paths: Paths, s: Selection, query: Query) {
  const notes: string[] = []
  const oldLinks = ['.zprofile', '.zshrc'].filter((file) => {
    const path = join(paths.home, file)
    return (
      lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() &&
      readlinkSync(path).includes('.mac-setup/')
    )
  })
  if (oldLinks.length) notes.push(`Keep mac-setup: ${oldLinks.join(' and ')} still depend on it.`)
  const legacy = [
    '.volta',
    '.pyenv',
    '.vite-plus/bin/node',
    '.local/pipx/venvs/poetry',
    '.config/fish/conf.d/turso_cli.env.fish',
  ].filter((file) => existsSync(join(paths.home, file)))
  if (legacy.length)
    notes.push(`Review before switching shells: ${legacy.map((file) => '~/' + file).join(', ')}`)
  const bin = join(paths.prefix, 'bin')
  if (!existsSync(join(bin, 'brew'))) notes.push('Homebrew is missing. See https://brew.sh.')
  if (query(['/usr/bin/xcode-select', '-p']) === undefined)
    notes.push('Check Xcode Command Line Tools: xcode-select --install')
  if (s.desktop === 'dinky')
    notes.push('Pause Spaceman and JankyBorders before opening Dinky. Check dinky doctor.')
  const timezone = query(['/usr/bin/readlink', '/etc/localtime'])
  if (!timezone?.endsWith('/Europe/Lisbon')) notes.push('Check time zone: Europe/Lisbon.')
  return notes
}

export function macPreferences(query: Query): Action[] {
  const wanted: [string, string, string, string][] = [
    ['NSGlobalDomain', 'AppleLocale', '-string', 'en_US@rg=ptzzzz'],
    ['com.apple.finder', 'FXPreferredViewStyle', '-string', 'Nlsv'],
    ['com.apple.dock', 'mru-spaces', '-bool', 'false'],
    ['com.apple.WindowManager', 'EnableTiledWindowMargins', '-bool', 'false'],
  ]
  const actions: Action[] = []
  for (const [domain, key, type, value] of wanted) {
    const current = query(['/usr/bin/defaults', 'read', domain, key])
    if (current === value || (type === '-bool' && current === '0')) continue
    const command: Command = ['/usr/bin/defaults', 'write', domain, key, type, value]
    actions.push({ label: `${domain} ${key} → ${value}`, command })
  }
  return actions
}
