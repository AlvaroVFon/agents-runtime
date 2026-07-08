import type { IdentityStackEntry } from './identity_types.js'

export class IdentityContext {
  private readonly stack: IdentityStackEntry[] = []

  push(entry: IdentityStackEntry): void {
    this.stack.push(entry)
  }

  pop(): IdentityStackEntry | undefined {
    return this.stack.pop()
  }

  get current(): IdentityStackEntry | undefined {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : undefined
  }

  get isEmpty(): boolean {
    return this.stack.length === 0
  }

  buildIdentityBlock(): string {
    if (this.stack.length === 0) return ''
    const lines = [
      '## Active Identities',
      '',
      'You have the following reasoning identities active',
      '(most specific on top):',
      '',
    ]
    for (let i = 0; i < this.stack.length; i++) {
      const entry = this.stack[i]!
      const prefix = i === 0 ? '→ ' : '  '
      lines.push(`${prefix}**${entry.name}** — ${entry.tagline}`)
    }
    lines.push(
      '',
      'Call load_identity_section with name and section',
      'for detailed principles, anti-patterns, or examples.',
    )
    return lines.join('\n')
  }
}
