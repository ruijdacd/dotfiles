import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  linkSync,
  readFileSync,
  readlinkSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, basename } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { parseTree, getNodeValue, type Node, type ParseError } from 'jsonc-parser'
import type { Stage } from './stages.ts'
import { defaults, parseSelection, type Selection } from './catalog.ts'

export type Paths = { root: string; home: string; prefix: string; apps: string; searchPath?: string[] }
export const selectionPath = (paths: Paths) => join(paths.home, '.config/dots/selection.json')
const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false })

export function load(paths: Paths): Selection {
  const file = selectionPath(paths)
  return stat(file) ? parseSelection(readFileSync(file, 'utf8')) : defaults('personal')
}

export function save(paths: Paths, selection: Selection) {
  const file = selectionPath(paths)
  if (blockedParent(paths.home, file) || (stat(file) && !stat(file)?.isFile()))
    throw new Error(`Review ${file} first. Expected a regular file.`)
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(selection, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  renameSync(temp, file)
}

export type Link = { source: string; target: string }
export type FileState = 'linked' | 'missing' | 'matching' | 'local' | 'conflict' | 'blocked'

// A symlinked parent might point to another dotfiles checkout. Never write through it.
function blockedParent(home: string, target: string) {
  for (let dir = dirname(target); dir !== home; dir = dirname(dir)) {
    if (dir === dirname(dir)) throw new Error(`Target outside home: ${target}`)
    const entry = stat(dir)
    if (entry && !entry.isDirectory()) return true
  }
  return false
}

// Reject duplicate keys and parse errors instead of comparing partial documents.
function validTree(node: Node): boolean {
  const children = node.children ?? []
  if (node.type === 'object' && new Set(children.map((p) => p.children?.[0].value)).size !== children.length)
    return false
  return children.every(validTree)
}

function compareFile(link: Link): FileState {
  const local = readFileSync(link.target)
  const source = readFileSync(link.source)
  if (!link.source.endsWith('.json')) return local.equals(source) ? 'matching' : 'conflict'
  const errors: ParseError[] = []
  const parse = (bytes: Buffer) => parseTree(bytes.toString('utf8'), errors, { allowTrailingComma: true })
  const a = parse(local),
    b = parse(source)
  if (!a || !b || errors.length || !validTree(a) || !validTree(b)) return 'conflict'
  const actual = getNodeValue(a)
  const expected = getNodeValue(b)
  if (isDeepStrictEqual(actual, expected)) return 'matching'
  // Keep local Zed keys private. Only exact matches are eligible for adoption.
  if (
    link.source.endsWith('/zed/settings.json') &&
    a.type === 'object' &&
    b.type === 'object' &&
    Object.keys(expected).every(
      (key) => Object.hasOwn(actual, key) && isDeepStrictEqual(actual[key], expected[key]),
    )
  ) {
    return 'local'
  }
  return 'conflict'
}

export function fileState(home: string, link: Link): FileState {
  if (!existsSync(link.source)) throw new Error(`Missing source: ${link.source}`)
  if (blockedParent(home, link.target)) return 'blocked'
  const entry = stat(link.target)
  if (!entry) return 'missing'
  if (entry.isSymbolicLink() && resolve(dirname(link.target), readlinkSync(link.target)) === link.source)
    return 'linked'
  if (entry.isFile()) return compareFile(link)
  return entry.isSymbolicLink() ? 'conflict' : 'blocked'
}

// Move the exact original (including comments and permissions) into a private directory.
// Neither the replacement nor recovery can overwrite a file created concurrently.
export function adopt(paths: Paths, link: Link) {
  const backups = join(paths.home, '.local/state/dots/backups')
  if (fileState(paths.home, link) !== 'matching' || blockedParent(paths.home, join(backups, 'entry'))) {
    throw new Error(`Cannot safely adopt ${link.target}`)
  }
  mkdirSync(backups, { recursive: true, mode: 0o700 })
  const dir = mkdtempSync(join(backups, `${Date.now()}-`))
  const backup = join(dir, basename(link.target))
  renameSync(link.target, backup)
  try {
    if (fileState(paths.home, { ...link, target: backup }) !== 'matching')
      throw new Error('File changed during adoption')
    linkMissing(paths.home, link)
  } catch (error) {
    if (!stat(link.target) && !blockedParent(paths.home, link.target)) {
      try {
        linkSync(backup, link.target)
      } catch {
        /* Report the original location below. */
      }
    }
    throw new Error(`Could not adopt ${link.target}. Original preserved at ${backup}`, { cause: error })
  }
  return backup
}

export function linkMissing(home: string, link: Link) {
  const state = fileState(home, link)
  if (state === 'linked') return
  if (state !== 'missing') throw new Error(`Refusing to replace ${link.target}`)
  mkdirSync(dirname(link.target), { recursive: true })
  symlinkSync(link.source, link.target)
}

// Link individual files, not whole directories that also contain history and local state.
export function links(paths: Paths, s: Selection, only?: Stage) {
  const include = (stage: Stage) => !only || only === stage
  const config = join(paths.root, 'config')
  const result: Link[] = []
  if (include('shell'))
    result.push({ source: join(paths.root, 'dots'), target: join(paths.home, '.local/bin/dots') })
  const add = (path: string) =>
    result.push({ source: join(config, path), target: join(paths.home, '.config', path) })
  if (include('shell') && s.ids.includes('fish')) {
    add('fish/conf.d/01-dots.fish')
    add('fish/conf.d/20-shortcuts.fish')
    if (s.profile === 'work') add('fish/conf.d/30-work.fish')
    for (const name of ['gcd', 'grm', 'kp', 'mkcd']) add(`fish/functions/${name}.fish`)
    add('fish/completions/dots.fish')
  }
  if (include('shell') && s.ids.includes('starship')) add('starship.toml')
  if (include('git') && s.ids.includes('git')) {
    add('git/ignore')
    if (s.ids.includes('git-delta')) {
      result.push({
        source: join(paths.root, 'scripts/git-pager'),
        target: join(paths.home, '.local/bin/dots-git-pager'),
      })
      add('git/config')
    }
  }
  if (include('editor') && s.ids.includes('zed@preview')) {
    add('zed/settings.json')
    add('zed/keymap.json')
    add('zed/snippets/snippets.json')
  }
  if (include('runtimes') && s.ids.includes('mise')) {
    add('mise/conf.d/dots.toml')
    if (s.profile === 'work') add('mise/conf.d/dots-go.toml')
    if (s.yarn) add('mise/conf.d/dots-yarn.toml')
  }
  if (include('desktop') && s.desktop === 'spaceman') {
    result.push({
      source: join(config, 'spaceman/config.toml'),
      target: join(paths.home, 'Library/Application Support/Spaceman/config.toml'),
    })
  }
  return result
}
