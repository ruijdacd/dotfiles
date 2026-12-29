import { GroupMultiSelectPrompt } from '@clack/core'
import { limitOptions, symbol, MULTISELECT_INSTRUCTIONS } from '@clack/prompts'
import { catalog, groups, type Selection } from './catalog.ts'

type Choice = { value: string; label: string; hint: string }

// The high-level grouped picker always prints every label on submit and cancel.
// Use Clack's same keyboard handling and pagination, but collapse the answer to a count.
export function pickPackages(options: Record<string, Choice[]>, initialValues: string[]) {
  return new GroupMultiSelectPrompt<Choice>({
    options,
    initialValues,
    required: false,
    render() {
      const selected = this.value ?? []
      const marker = symbol(this.state)
      if (this.state === 'cancel') return `${marker}  Package selection cancelled`
      if (this.state === 'submit') return `${marker}  ${selected.length} packages selected`
      const lines = limitOptions({
        options: this.options,
        cursor: this.cursor,
        maxItems: 14,
        columnPadding: 3,
        style: (option, active) => {
          const group = option.group === true
          const checked = group ? this.isGroupSelected(option.value) : selected.includes(option.value)
          const label = group ? option.label : `${option.label} (${option.hint})`
          return `${active ? '›' : ' '} ${group ? '' : '  '}[${checked ? 'x' : ' '}] ${label}`
        },
      })
      return [
        `${marker}  Select packages to manage (${selected.length})`,
        ...lines,
        MULTISELECT_INSTRUCTIONS.join('  '),
      ].join('\n')
    },
  }).prompt()
}

export function selectionChanges(before: Selection, after: Selection) {
  const lines: string[] = []
  if (before.profile !== after.profile) lines.push(`Profile: ${before.profile} → ${after.profile}`)
  if (before.desktop !== after.desktop) lines.push(`Desktop: ${before.desktop} → ${after.desktop}`)
  if (before.yarn !== after.yarn) lines.push(`Yarn: ${after.yarn ? 'on' : 'off'}`)
  for (const [key, label] of Object.entries(groups)) {
    const changes: string[] = []
    for (const item of catalog) {
      if (item.group !== key) continue
      const wanted = after.ids.includes(item.id)
      if (before.ids.includes(item.id) !== wanted) changes.push(`${wanted ? '+' : '-'} ${item.name}`)
    }
    if (changes.length) {
      const rest = changes.length > 4 ? `, and ${changes.length - 4} more` : ''
      lines.push(`${label}: ${changes.slice(0, 4).join(', ')}${rest}`)
    }
  }
  return lines
}
