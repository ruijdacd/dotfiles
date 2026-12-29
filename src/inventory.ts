import { accessSync, constants, existsSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { catalog, desktops, vite, type Package } from './catalog.ts'
import type { Paths } from './files.ts'
import type { Query } from './plan.ts'

const normalize = (name: string) => name.normalize('NFC').toLowerCase()

function names(item: Package) {
  return item.app ? [item.app, ...(item.aliases ?? [])].map(normalize) : []
}

function applications(paths: Paths) {
  const result = new Map<string, string[]>()
  for (const dir of new Set([paths.apps, join(paths.home, 'Applications')])) {
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir)) {
      if (!/\.app$/i.test(file)) continue
      const key = normalize(file.slice(0, -4))
      const path = join(dir, file)
      if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
        result.set(key, [...(result.get(key) ?? []), path])
      }
    }
  }
  return result
}

// Only inspect files. Never run a discovered command or count two links to the same binary twice.
function executables(paths: Paths, command: string) {
  const found = new Map<string, string>()
  const dirs = [...(paths.searchPath ?? []), join(paths.prefix, 'bin'), join(paths.home, '.local/bin')]
  if (command === 'vp') dirs.push(join(paths.home, '.vite-plus/bin'))
  if (command === 'opencode') dirs.push(join(paths.home, '.opencode/bin'))
  if (command === 'rustup') dirs.push(join(paths.home, '.cargo/bin'))
  for (const dir of new Set(dirs)) {
    if (!isAbsolute(dir)) continue
    const path = join(dir, command)
    try {
      if (!statSync(path).isFile()) continue
      accessSync(path, constants.X_OK)
      const real = realpathSync(path)
      if (!found.has(real)) found.set(real, path)
    } catch (error) {
      if (
        !['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP'].includes(
          (error as NodeJS.ErrnoException).code ?? '',
        )
      )
        throw error
    }
  }
  return found
}

export type Detection = {
  state: 'managed' | 'external' | 'missing' | 'conflict'
  detail?: string
  offPath?: string
}

export function inventory(paths: Paths, query: Query) {
  const apps = applications(paths)
  const display = (path: string) =>
    path.startsWith(paths.home + '/') ? '~' + path.slice(paths.home.length) : path

  function detect(item: Package): Detection {
    const token = item.id.split('/').at(-1)!
    const receipt = existsSync(join(paths.prefix, 'Caskroom', token))
    if (item.app) {
      const matches = names(item).flatMap((name) => apps.get(name) ?? [])
      if (matches.length > 1) return { state: 'conflict', detail: matches.map(display).join(', ') }
      const app = matches[0]
      if (!app)
        return receipt ? { state: 'conflict', detail: 'stale Homebrew receipt' } : { state: 'missing' }
      if (item.id === 'snug-tiler' && existsSync(join(paths.prefix, 'Caskroom/snug')))
        return { state: 'conflict', detail: 'verify Snug is the tiler' }
      if (item.bundle) {
        const id = query([
          '/usr/bin/plutil',
          '-extract',
          'CFBundleIdentifier',
          'raw',
          join(app, 'Contents/Info.plist'),
        ])
        if (id !== item.bundle) return { state: 'conflict', detail: 'check bundle identity' }
      }
      const managed =
        item.kind === 'mas'
          ? existsSync(join(app, 'Contents/_MASReceipt/receipt'))
          : item.kind === 'cask' && receipt
      return { state: managed ? 'managed' : 'external', detail: display(app) }
    }

    const managed =
      item.kind === 'formula'
        ? existsSync(join(paths.prefix, 'opt', token)) ||
          (item.id === vite && existsSync(join(paths.prefix, 'opt/vite-plus')))
        : receipt
    // Keg-only database packages are not interchangeable with a random psql on PATH.
    if (item.id === 'libpq' || item.id.startsWith('postgresql@') || item.id === 'git-delta') {
      return { state: managed ? 'managed' : 'missing' }
    }
    const command = item.command ?? token
    const locations = [...executables(paths, command).values()]
    // Fallback locations prevent a duplicate install, but the shell only searches PATH.
    const offPath =
      paths.searchPath &&
      !paths.searchPath.some((dir) => isAbsolute(dir) && locations.includes(resolve(dir, command)))
        ? command
        : undefined
    // macOS keeps these fallbacks even after a Homebrew installation.
    const primary = locations.filter((path) => !path.startsWith('/usr/bin/'))
    if (primary.length > 1) {
      return { state: 'conflict', detail: `multiple commands: ${primary.map(display).join(', ')}` }
    }
    if (managed) {
      // A cask can link an executable outside the prefix (e.g. AWS Session Manager).
      if (item.kind === 'cask' && !existsSync(join(paths.prefix, 'bin', item.command ?? token))) {
        return { state: 'conflict', detail: 'stale Homebrew receipt' }
      }
      return { state: 'managed', offPath }
    }
    if (locations.length) return { state: 'external', detail: display(primary[0] ?? locations[0]), offPath }
    return { state: 'missing' }
  }

  function unmanaged() {
    const known = new Set(
      [
        'Safari',
        'Self Service',
        'Get Admin',
        'Jamf Trust',
        'JamfProtect',
        'App Auto-Patch',
        'Claude Code URL Handler',
      ].map(normalize),
    )
    for (const pkg of [...catalog, ...Object.values(desktops).flat()]) {
      for (const name of names(pkg)) known.add(name)
    }
    return [...apps]
      .filter(([name]) => !known.has(name))
      .flatMap(([, paths]) => paths.map((path) => path.split('/').at(-1)!))
  }
  return { detect, unmanaged }
}
