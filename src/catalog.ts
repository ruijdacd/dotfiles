export const vite = 'voidzero-dev/vite-plus/vp'

export type Profile = 'personal' | 'work'
export type Group = 'essential' | 'work' | 'optional' | 'workOptional' | 'experiment'
export type Desktop = 'spaceman' | 'dinky' | 'snug' | 'none'
export type Package = {
  id: string
  name: string
  group: Group
  kind: 'cask' | 'formula' | 'manual' | 'mas'
  app?: string
  aliases?: string[]
  bundle?: string
  command?: string
  store?: string
  url?: string
}

export const groups: Record<Group, string> = {
  essential: 'Essential',
  work: 'Work',
  optional: 'Optional',
  workOptional: 'Optional for work',
  experiment: 'Experiments',
}

function app(group: Group, id: string, name: string, bundleName = name, bundle?: string): Package {
  return { group, id, kind: 'cask', name, app: bundleName, bundle }
}

const commands: Record<string, string> = {
  ripgrep: 'rg',
  awscli: 'aws',
  'kubernetes-cli': 'kubectl',
  kubelogin: 'kubectl-oidc_login',
  tlrc: 'tldr',
}

function tools(group: Group, ...ids: string[]): Package[] {
  return ids.map((id) => ({ group, id, kind: 'formula', name: id.split('/').at(-1)!, command: commands[id] }))
}

// A bundle name is a detection hint, not an instruction to adopt it into Homebrew.
export const catalog: Package[] = [
  app('essential', '1password', '1Password'),
  {
    group: 'essential',
    id: '1password-safari',
    name: '1Password for Safari',
    app: '1Password for Safari',
    kind: 'mas',
    store: '1569813296',
  },
  {
    group: 'essential',
    id: 'achico',
    name: 'Achico',
    app: 'Achico',
    kind: 'manual',
    url: 'https://github.com/nuance-dev/achico/releases',
  },
  app('essential', 'billy', 'Billy'),
  app('essential', 'cleanshot', 'CleanShot X'),
  { group: 'essential', id: 'delta', name: 'Delta', app: 'Delta', kind: 'manual', url: 'https://delta.dev' },
  { group: 'essential', id: 'elyx', name: 'Elyx', app: 'Elyx', kind: 'manual', url: 'https://elyx.design' },
  app('essential', 'helium-browser', 'Helium', 'Helium', 'net.imput.helium'),
  app('essential', 'monitorcontrol', 'MonitorControl'),
  app('essential', 'nimbra-mail/tap/nimbra', 'Nimbra'),
  app('essential', 'raycast', 'Raycast'),
  app('essential', 'rex-app', 'Rex'),
  app('essential', 'sanesidebuttons', 'SaneSideButtons'),
  app('essential', 'telegram', 'Telegram'),
  { group: 'essential', id: 'xcode', name: 'Xcode', app: 'Xcode', kind: 'mas', store: '497799835' },
  { ...app('essential', 'zen@twilight', 'Zen Twilight', 'Twilight'), aliases: ['Zen Twilight'] },
  app('essential', 'zed@preview', 'Zed Preview'),

  app('work', 'docker-desktop', 'Docker Desktop', 'Docker'),
  app('work', 'figma', 'Figma'),
  app('work', 'linear', 'Linear'),
  app('work', 'jasonlong/tap/octodot', 'Octodot'),
  app('work', 'orbstack', 'OrbStack'),
  app('work', 'slack', 'Slack'),
  app('work', 'tailscale-app', 'Tailscale'),
  app('work', 'zoom', 'Zoom', 'zoom.us'),

  app('optional', 'alcove', 'Alcove'),
  app('optional', 'appcleaner', 'AppCleaner'),
  app('optional', 'betterdisplay', 'BetterDisplay'),
  app('optional', 'chatgpt', 'ChatGPT'),
  app('optional', 'discord', 'Discord'),
  app('optional', 'expressvpn', 'ExpressVPN'),
  app('optional', 'gitbutler', 'GitButler'),
  app('optional', 'google-chrome', 'Google Chrome'),
  app('optional', 'httpie-desktop', 'HTTPie'),
  app('optional', 'ollama-app', 'Ollama'),
  app('optional', 'osaurus', 'Osaurus'),
  app('optional', 'perplexity', 'Perplexity'),
  app('optional', 'search-browser', 'Search'),
  app('optional', 'stremio', 'Stremio'),
  app('optional', 'transmission', 'Transmission'),
  app('optional', 'tuna', 'Tuna'),
  app('optional', 'vlc', 'VLC'),
  { group: 'optional', id: 'felixkratz/formulae/borders', name: 'JankyBorders', kind: 'formula' },
  app('workOptional', 'opencode-desktop', 'OpenCode Desktop', 'OpenCode'),
  app('workOptional', 'proxyman', 'Proxyman'),
  app('workOptional', 't3-code@nightly', 'T3 Code Nightly', 'T3 Code (Nightly)'),
  app('experiment', 'karabiner-elements', 'Karabiner-Elements'),
  app('experiment', 'capso', 'Capso'),
  app('experiment', 'ohmyshot', 'OhMyShot'),

  ...tools(
    'essential',
    'fish',
    'starship',
    'zoxide',
    'fzf',
    'eza',
    'fd',
    'ripgrep',
    'bat',
    'git',
    'gh',
    'git-delta',
    'jq',
    'mkcert',
    'mise',
    'rustup',
    'uv',
    'xcodegen',
    'opencode',
    'rtk',
  ),
  { group: 'essential', id: vite, name: 'Vite+', kind: 'formula' },
  { group: 'essential', id: 'codex', name: 'Codex CLI', kind: 'cask', command: 'codex' },
  { group: 'essential', id: '1password-cli', name: '1Password CLI', kind: 'cask', command: 'op' },
  ...tools(
    'work',
    'awscli',
    'chamber',
    'kubernetes-cli',
    'helm',
    'kubelogin',
    'kubeseal',
    'golangci-lint',
    'act',
    'libpq',
    'postgresql@19',
  ),
  { group: 'work', id: 'azure-cli', name: 'Azure CLI', kind: 'cask', command: 'az' },
  { group: 'work', id: 'timescale/tap/tiger-cli', name: 'Tiger CLI', kind: 'cask', command: 'tiger' },
  {
    group: 'work',
    id: 'session-manager-plugin',
    name: 'AWS Session Manager',
    kind: 'cask',
    command: 'session-manager-plugin',
  },
  ...tools(
    'optional',
    'atuin',
    'yazi',
    'lazygit',
    'gitui',
    'dinodanic/tap/diny',
    'yq',
    'hyperfine',
    'btop',
    'dust',
    'tlrc',
    'mole',
    'mas',
    'cmake',
    'poppler',
    'actionlint',
    'zizmor',
  ),
  { group: 'workOptional', id: 'localxpose', name: 'LocalXpose', kind: 'cask', command: 'loclx' },
  ...tools('workOptional', 'render'),
]

export const desktops: Record<Desktop, Package[]> = {
  spaceman: [app('essential', 'anomaly-spaceman', 'Spaceman', 'Spaceman', 'anomaly.spaceman')],
  dinky: [
    app('experiment', 'mikker/tap/dinky', 'Dinky', 'dinky'),
    { group: 'experiment', id: 'felixkratz/formulae/sketchybar', name: 'SketchyBar', kind: 'formula' },
    { group: 'experiment', id: 'font-sketchybar-app-font', name: 'SketchyBar app font', kind: 'cask' },
  ],
  snug: [
    {
      group: 'experiment',
      id: 'snug-tiler',
      name: 'Snug',
      app: 'Snug',
      kind: 'manual',
      url: 'https://snugformac.app/',
    },
  ],
  none: [],
}

export function available(profile: Profile) {
  return catalog.filter((item) => profile === 'work' || !['work', 'workOptional'].includes(item.group))
}

export type Selection = { profile: Profile; desktop: Desktop; ids: string[]; yarn: boolean }

export function defaults(profile: Profile): Selection {
  const ids = available(profile)
    .filter((p) => p.group === 'essential' || p.group === 'work')
    .map((p) => p.id)
  return { profile, desktop: 'spaceman', ids, yarn: false }
}

export function parseSelection(text: string): Selection {
  const value = JSON.parse(text)
  if (
    !value ||
    !['personal', 'work'].includes(value.profile) ||
    !Object.hasOwn(desktops, value.desktop) ||
    typeof value.desktop !== 'string' ||
    typeof value.yarn !== 'boolean' ||
    !Array.isArray(value.ids) ||
    !value.ids.every((id: unknown) => available(value.profile).some((p) => p.id === id))
  ) {
    throw new Error('Invalid selection. Review ~/.config/dots/selection.json before continuing.')
  }
  return value
}

export function packages(s: Selection) {
  return [...available(s.profile).filter((p) => s.ids.includes(p.id)), ...desktops[s.desktop]]
}
