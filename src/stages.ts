import { desktops, vite, type Package } from './catalog.ts'

export const stages = ['packages', 'runtimes', 'shell', 'git', 'editor', 'desktop'] as const
export type Stage = (typeof stages)[number]

export function parseStage(command: string, values: string[] = []): Stage | undefined {
  if (!values.length) return
  const stage = stages.find((name) => name === values[0])
  if (command !== 'apply' || values.length !== 1 || !stage) {
    throw new Error(`Use dots apply --only with one stage: ${stages.join(', ')}.`)
  }
  return stage
}

// Keep runtime setup with its installers. For example, a fresh vp install needs vp env off.
const runtimeTools = new Set(['mise', 'uv', 'rustup', vite])
const desktopTools = new Set([
  ...Object.values(desktops)
    .flat()
    .map((p) => p.id),
  'felixkratz/formulae/borders',
  'karabiner-elements',
])

export function packageStage(item: Package): Stage {
  if (desktopTools.has(item.id)) return 'desktop'
  if (runtimeTools.has(item.id)) return 'runtimes'
  return 'packages'
}
