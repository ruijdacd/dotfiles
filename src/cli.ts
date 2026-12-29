import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import * as ui from '@clack/prompts'
import { available, defaults, groups, packages, type Desktop, type Selection } from './catalog.ts'
import { adopt, load, save, selectionPath, type Paths } from './files.ts'
import { apply, diagnostics, diff, macPreferences, reader } from './host.ts'
import { plan, type Action, type Plan } from './plan.ts'
import { inventory } from './inventory.ts'
import { pickPackages, selectionChanges } from './selection.ts'
import { parseStage, stages } from './stages.ts'

const help = `dots [command] [--profile personal|work] [--dry-run] [--verbose]

  status     Inspect the selected packages and configuration (default)
  apps       Choose a profile, apps and CLI tools. Save locally, without installing
  desktop    Choose a desktop preset. Do not start or stop apps
  adopt      Back up and link selected matching files only
  diff       Show local config differences. Output can include private values
  doctor     Check migration risks and show uncatalogued apps
  update     List available Homebrew updates for the selection
  apply      Confirm the plan to install missing tools and create missing links
             --only ${stages.join('|')}
  macos      Review and confirm optional macOS preferences separately
  bootstrap  Prepare Node and dependencies via install.sh (separate from apply)`

const paths: Paths = {
  root: resolve(import.meta.dirname, '..'),
  home: homedir(),
  apps: '/Applications',
  searchPath: process.env.PATH?.split(':'),
  prefix:
    process.env.HOMEBREW_PREFIX || (existsSync('/opt/homebrew/bin/brew') ? '/opt/homebrew' : '/usr/local'),
}
const query = reader(paths)

function answer<T>(value: T | typeof ui.CANCEL_SYMBOL | undefined): T {
  if (value === undefined || ui.isCancel(value)) {
    ui.cancel('Cancelled.')
    process.exit(0)
  }
  return value
}

function interactive() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('Use an interactive terminal or --dry-run.')
}

async function choose(s: Selection, desktop: boolean, explicitProfile: boolean): Promise<Selection> {
  interactive()
  if (desktop) {
    const pick = answer(
      await ui.select<Desktop>({
        message: 'Which desktop should dots prepare?',
        initialValue: s.desktop,
        options: [
          { value: 'spaceman', label: 'Spaceman' },
          { value: 'snug', label: 'Snug', hint: 'manual installation' },
          { value: 'none', label: 'Do not manage the desktop' },
        ],
      }),
    )
    return { ...s, desktop: pick }
  }
  const profile = explicitProfile
    ? s.profile
    : answer(
        await ui.select({
          message: 'Which profile?',
          initialValue: s.profile,
          options: [
            { value: 'personal', label: 'Personal' },
            { value: 'work', label: 'Work' },
          ] as const,
        }),
      )
  const initial = s.profile === profile ? s : defaults(profile)
  const options: Record<string, { value: string; label: string; hint: string }[]> = {}
  const { detect } = inventory(paths, query)
  for (const p of available(profile)) {
    const group = (options[groups[p.group]] ??= [])
    group.push({ value: p.id, label: p.name, hint: `${p.kind} · ${detect(p).state}` })
  }
  const ids = answer(await pickPackages(options, initial.ids))
  const yarn =
    ids.includes('mise') &&
    answer(await ui.confirm({ message: 'Include Yarn through mise?', initialValue: initial.yarn }))
  return { profile, ids, desktop: s.desktop, yarn }
}

function describe(actions: Action[]) {
  for (const action of actions) {
    console.log(`  + ${action.label}`)
    if ('command' in action) console.log(`    ${action.command.join(' ')}`)
  }
}

function summary(result: Plan, verbose: boolean, showActions: boolean) {
  const { ready, actions, external, adoptable, review } = result
  const commands = actions.filter((a) => 'command' in a)
  console.log(
    `${ready.length} managed · ${external.length} external · ${actions.length} proposed · ${adoptable.length} matching · ${review.length} to review`,
  )
  if (verbose) {
    if (ready.length) console.log(`  Managed: ${ready.join(', ')}`)
    for (const name of external) console.log(`  External: ${name}`)
  } else if (!showActions) {
    const installs = commands.filter((a) => a.command[1] === 'install' && a.command[0].endsWith('/brew'))
    if (installs.length)
      console.log(`  Packages: ${installs.map((a) => a.label.replace(/^Install /, '')).join(', ')}`)
    for (const action of commands) if (!installs.includes(action)) console.log(`  ${action.label}`)
    if (actions.length > commands.length) console.log(`  Links: ${actions.length - commands.length} missing`)
  }
  for (const link of adoptable) console.log(`  Matches: ${link.target.replace(paths.home, '~')}`)
  for (const note of review) console.log(`  ! ${note}`)
}

async function adoptMatching(result: Plan, dry: boolean) {
  const { adoptable } = result
  if (!adoptable.length) return console.log('No matching files to adopt.')
  if (dry) {
    for (const link of adoptable) console.log(`  Back up and link ${link.target}`)
    return console.log('No changes made.')
  }
  interactive()
  const selected = answer(
    await ui.multiselect({
      message: 'Choose matching files. Originals go to ~/.local/state/dots/backups.',
      options: adoptable.map((link, index) => ({ value: index, label: link.target })),
    }),
  )
  if (
    !answer(
      await ui.confirm({
        message: `Replace ${selected.length} files with links to ${paths.root}?`,
        initialValue: false,
      }),
    )
  )
    return
  for (const index of selected) {
    const link = adoptable[index]
    console.log(`${link.target} backed up at ${adopt(paths, link)}`)
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      profile: { type: 'string' },
      only: { type: 'string', multiple: true },
      'dry-run': { type: 'boolean' },
      verbose: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return console.log(help)
  const [cmd = 'status'] = positionals
  if (
    positionals.length > 1 ||
    !['status', 'apps', 'desktop', 'doctor', 'adopt', 'diff', 'update', 'apply', 'macos'].includes(cmd)
  )
    throw new Error(help)
  if (process.platform !== 'darwin') throw new Error('This setup requires macOS.')
  const profile = values.profile
  if (profile !== undefined && profile !== 'personal' && profile !== 'work')
    throw new Error('Choose personal or work.')
  const only = parseStage(cmd, values.only)
  const saved = load(paths)
  const s =
    profile !== undefined && profile !== saved.profile
      ? { ...defaults(profile), desktop: saved.desktop }
      : saved
  const dry = values['dry-run'] ?? false
  const verbose = values.verbose ?? false
  console.log(`dots · ${s.profile} · ${s.desktop}${only ? ` · ${only}` : ''}${dry ? ' · preview' : ''}`)
  if (cmd === 'diff') return diff(paths, s)
  if (cmd === 'status' || cmd === 'doctor') {
    const edits = query([
      '/usr/bin/git',
      '--no-optional-locks',
      '-C',
      paths.root,
      'status',
      '--short',
      '--',
      'config',
    ])
    if (edits) console.log(`Configuration changes in Git:\n${edits}`)
  }
  if (cmd === 'update') {
    const outdated = query([join(paths.prefix, 'bin/brew'), 'outdated', '--json=v2'])
    if (!outdated) throw new Error('Cannot read the Homebrew update list.')
    const { formulae, casks } = JSON.parse(outdated)
    const { detect } = inventory(paths, query)
    const tokens = new Set(
      packages(s)
        .filter((p) => ['formula', 'cask'].includes(p.kind) && detect(p).state === 'managed')
        .map((p) => p.id.split('/').at(-1)),
    )
    const updates = [...formulae, ...casks].filter((p) => tokens.has(p.name.split('/').at(-1)))
    for (const p of updates) console.log(`${p.name} → ${p.current_version}`)
    return console.log(`${updates.length} selected updates in Homebrew metadata. Nothing installed.`)
  }
  if (cmd === 'apps' || cmd === 'desktop') {
    const selection = await choose(s, cmd === 'desktop', profile !== undefined)
    const changes = selectionChanges(saved, selection)
    const exists = existsSync(selectionPath(paths))
    if (!changes.length && exists) return ui.outro('Selection unchanged.')
    ui.log.info(changes.length ? changes.join('\n') : 'Using the default selection.')
    if (dry) return ui.outro('Preview only. No changes saved.')
    if (
      answer(
        await ui.confirm({ message: `Save this selection to ${selectionPath(paths)}?`, initialValue: false }),
      )
    ) {
      save(paths, selection)
      ui.outro('Saved locally. Run dots status to review the plan.')
    }
    return
  }
  if (!dry && ['apply', 'adopt'].includes(cmd) && paths.root.toLowerCase().includes('/delta/worktrees/')) {
    throw new Error('Use a permanent checkout for links. Preview here with --dry-run.')
  }
  if (!existsSync(selectionPath(paths)))
    console.log('No saved selection. Use dots apps to choose what to manage.')
  let actions: Action[]
  if (cmd === 'macos') {
    actions = macPreferences(query)
    console.log('Set the time zone to Europe/Lisbon manually if needed. No change to the Dock visibility.')
  } else {
    const result = plan(paths, s, query, only)
    if (cmd === 'adopt') return adoptMatching(result, dry)
    actions = result.actions
    summary(result, verbose, cmd === 'apply')
    if (cmd === 'doctor') {
      for (const note of diagnostics(paths, query)) console.log(`  ! ${note}`)
      const outside = inventory(paths, query).unmanaged()
      console.log(
        `Outside the catalog: ${outside.length} apps (no action)${verbose ? ': ' + outside.join(', ') : ''}`,
      )
    }
    if (!verbose && cmd !== 'apply')
      return console.log('No changes made. Use --verbose for paths and commands.')
  }
  describe(actions)
  if (dry || !['apply', 'macos'].includes(cmd) || !actions.length) return console.log('No changes made.')
  interactive()
  if (!answer(await ui.confirm({ message: `Apply these ${actions.length} actions?`, initialValue: false })))
    return
  apply(paths, actions)
  ui.outro('Done. Existing files and unselected packages were not removed.')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
