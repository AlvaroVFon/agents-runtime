#!/usr/bin/env pnpm tsx
/**
 * analyze_metrics.ts — Context consumption analysis for agent sessions.
 *
 * Usage:
 *   pnpm analyze:metrics                              # analyze all sessions/metrics/*.jsonl
 *   pnpm analyze:metrics sessions/metrics/<file>.jsonl # analyze one metrics file
 *   pnpm analyze:metrics --verbose                     # detailed output
 *   pnpm analyze:metrics --history                     # analyze history files instead
 *   pnpm analyze:metrics --history --verbose           # detailed history analysis
 */

import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

interface CounterEntry {
  type: 'counter'
  name: string
  labels: Record<string, string>
  value: number
}

interface HistogramEntry {
  type: 'histogram'
  name: string
  labels: Record<string, string>
  count: number
  sum: number
  min: number
  max: number
  avg: number
  p50: number
  p95: number
}

type Entry = CounterEntry | HistogramEntry

interface ToolStats {
  calls: number
  totalChars: number
  totalTokens: number
  avgLatencyMs: number
  avgCharsPerCall: number
  avgTokensPerCall: number
}

function parseMetricsFile(filePath: string): Entry[] {
  const content = readFileSync(filePath, 'utf-8')
  const lines = content.trim().split('\n').filter(Boolean)
  return lines.map((line) => JSON.parse(line) as Entry)
}

function groupByTool(entries: Entry[]): Map<string, ToolStats> {
  const tools = new Map<string, ToolStats>()

  for (const entry of entries) {
    const toolName = entry.labels.toolName
    if (!toolName) continue

    if (!tools.has(toolName)) {
      tools.set(toolName, {
        calls: 0,
        totalChars: 0,
        totalTokens: 0,
        avgLatencyMs: 0,
        avgCharsPerCall: 0,
        avgTokensPerCall: 0,
      })
    }

    const stats = tools.get(toolName)!

    if (entry.type === 'counter') {
      switch (entry.name) {
        case 'tool.calls':
          stats.calls = entry.value
          break
        case 'tool.output_chars':
          stats.totalChars = entry.value
          break
        case 'tool.output_tokens':
          stats.totalTokens = entry.value
          break
      }
    } else if (entry.type === 'histogram' && entry.name === 'tool.latency_ms') {
      stats.avgLatencyMs = entry.avg
    }
  }

  // Calculate per-call averages
  for (const [, stats] of tools) {
    if (stats.calls > 0) {
      stats.avgCharsPerCall = Math.round(stats.totalChars / stats.calls)
      stats.avgTokensPerCall = Math.round(stats.totalTokens / stats.calls)
    }
  }

  return tools
}

function sumCounter(entries: Entry[], name: string): number {
  let total = 0
  for (const e of entries) {
    if (e.type === 'counter' && e.name === name) total += e.value
  }
  return total
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0'
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US')
}

function header(text: string, char = '═'): string {
  const width = 80
  const side = Math.floor((width - text.length - 2) / 2)
  const left = char.repeat(Math.max(0, side))
  const right = char.repeat(Math.max(0, width - left.length - text.length - 2))
  return `${left} ${text} ${right}`
}

function analyze(entries: Entry[], verbose: boolean): void {
  const toolStats = groupByTool(entries)
  const totalToolChars = sumCounter(entries, 'tool.output_chars')
  const totalToolTokens = sumCounter(entries, 'tool.output_tokens')
  const totalToolCalls = sumCounter(entries, 'tool.calls')
  const promptTokens = sumCounter(entries, 'tokens.prompt')
  const completionTokens = sumCounter(entries, 'tokens.completion')
  const totalModelTokens = promptTokens + completionTokens

  console.log(`\n  ${header('Tool Output Analysis')}`)
  console.log()

  if (totalToolCalls === 0) {
    console.log('  No tool calls recorded in this session.')
    console.log()
    return
  }

  console.log(
    `  Total tool output:  ${formatNumber(totalToolTokens)} tok (${formatBytes(totalToolChars)})`,
  )
  console.log(
    `  Total model tokens: ${formatNumber(totalModelTokens)} tok (${formatNumber(promptTokens)} prompt + ${formatNumber(completionTokens)} completion)`,
  )
  console.log(`  Total tool calls:   ${formatNumber(totalToolCalls)}`)
  console.log()

  const tor = totalModelTokens > 0 ? totalToolTokens / totalModelTokens : 0
  console.log(`  Tool Output Ratio (TOR): ${(tor * 100).toFixed(1)}%`)
  if (tor > 0.6) {
    console.log('  ⚠️  TOR > 60% — context is dominated by tool outputs. Truncation needed.')
  } else if (tor > 0.4) {
    console.log('  ⚡ TOR > 40% — tool outputs are significant. Monitor closely.')
  } else {
    console.log('  ✅ TOR within acceptable range.')
  }
  console.log()

  if (verbose) {
    console.log(`  ${header('Per-Tool Breakdown')}`)
    console.log()
    console.log(
      `  ${'Tool'.padEnd(14)} ${'Calls'.padStart(5)} ${'Chars'.padStart(12)} ${'Tokens'.padStart(8)} ${'%'.padStart(6)} ${'Avg/ call'.padStart(12)}`,
    )
    console.log(
      `  ${'─'.repeat(14)} ${'─'.repeat(5)} ${'─'.repeat(12)} ${'─'.repeat(8)} ${'─'.repeat(6)} ${'─'.repeat(12)}`,
    )

    const sorted = [...toolStats.entries()].sort((a, b) => b[1].totalChars - a[1].totalChars)
    for (const [name, stats] of sorted) {
      const pct = totalToolChars > 0 ? (stats.totalChars / totalToolChars) * 100 : 0
      console.log(
        `  ${name.padEnd(14)} ${String(stats.calls).padStart(5)} ${formatBytes(stats.totalChars).padStart(12)} ${formatNumber(stats.totalTokens).padStart(8)} ${pct.toFixed(1).padStart(5)}% ${formatBytes(stats.avgCharsPerCall).padStart(12)}`,
      )
      if (verbose) {
        console.log(
          `  ${''.padEnd(14)} ${''.padStart(5)} ${''.padStart(12)} ${''.padStart(8)} ${''.padStart(6)} latency avg ${stats.avgLatencyMs.toFixed(0).padStart(4)}ms   tok avg ${formatNumber(stats.avgTokensPerCall).padStart(5)}`,
        )
      }
    }
    console.log()

    // Highlight the top contributor
    const top = sorted[0]
    if (top) {
      const [topName, topStats] = top
      const topPct = totalToolChars > 0 ? (topStats.totalChars / totalToolChars) * 100 : 0
      console.log(`  🔴 Top contributor: "${topName}" — ${topPct.toFixed(1)}% of all tool output`)
      if (topStats.avgCharsPerCall > 10_000) {
        console.log(
          `     High avg output (${formatBytes(topStats.avgCharsPerCall)}/call) — consider truncation or chunking`,
        )
      }
    }
    console.log()

    if (tor > 0.4) {
      console.log(`  ${header('Recommendations')}`)
      console.log()
      for (const [name, stats] of sorted) {
        const pct = totalToolChars > 0 ? (stats.totalChars / totalToolChars) * 100 : 0
        if (pct > 20 && stats.avgCharsPerCall > 5_000) {
          console.log(
            `  • "${name}" → ${pct.toFixed(0)}% of output, ${formatBytes(stats.avgCharsPerCall)}/call avg`,
          )
          if (name === 'read_file') {
            console.log('    Action: Implement offset/limit parameters for chunked reads')
          } else if (name === 'bash') {
            console.log('    Action: Apply output truncation with maxOutputTokens')
          } else {
            console.log('    Action: Consider reducing default output limits')
          }
        }
      }
      console.log()
    }
  } else {
    // Non-verbose: just summary table
    console.log(`  ${header('Breakdown')}`)
    console.log()
    console.log(
      `  ${'Tool'.padEnd(14)} ${'Calls'.padStart(5)} ${'Chars'.padStart(12)} ${'Tokens'.padStart(8)} ${'%'.padStart(6)}`,
    )
    console.log(
      `  ${'─'.repeat(14)} ${'─'.repeat(5)} ${'─'.repeat(12)} ${'─'.repeat(8)} ${'─'.repeat(6)}`,
    )

    const sorted = [...toolStats.entries()].sort((a, b) => b[1].totalChars - a[1].totalChars)
    for (const [name, stats] of sorted) {
      const pct = totalToolChars > 0 ? (stats.totalChars / totalToolChars) * 100 : 0
      console.log(
        `  ${name.padEnd(14)} ${String(stats.calls).padStart(5)} ${formatBytes(stats.totalChars).padStart(12)} ${formatNumber(stats.totalTokens).padStart(8)} ${pct.toFixed(1).padStart(5)}%`,
      )
    }
    console.log()

    // Recommendation hint
    if (tor > 0.6) {
      console.log('  ⚠️  TOR > 60% — run with --verbose for detailed recommendations.')
      console.log()
    }
  }
}

// ── History file analysis ──────────────────────────────────────────────────

interface HistoryEntry {
  ts: string
  tokens: number
  msg: { role: string; content: string; toolCallId?: string }
}

interface RoleStats {
  count: number
  totalTokens: number
  minTokens: number
  maxTokens: number
}

function parseHistoryFile(filePath: string): HistoryEntry[] {
  const content = readFileSync(filePath, 'utf-8')
  const lines = content.trim().split('\n').filter(Boolean)
  return lines.map((line) => JSON.parse(line) as HistoryEntry)
}

function analyzeHistory(entries: HistoryEntry[], verbose: boolean): void {
  const roles = new Map<string, RoleStats>()
  const steps: { idx: number; role: string; tokens: number; running: number }[] = []
  let runningTotal = 0

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!
    runningTotal += e.tokens

    let stats = roles.get(e.msg.role)
    if (!stats) {
      stats = { count: 0, totalTokens: 0, minTokens: Infinity, maxTokens: 0 }
      roles.set(e.msg.role, stats)
    }
    stats.count++
    stats.totalTokens += e.tokens
    if (e.tokens < stats.minTokens) stats.minTokens = e.tokens
    if (e.tokens > stats.maxTokens) stats.maxTokens = e.tokens

    if (verbose) {
      steps.push({ idx: i + 1, role: e.msg.role, tokens: e.tokens, running: runningTotal })
    }
  }

  console.log(`\n  ${header('History Composition Analysis')}`)
  console.log()

  if (entries.length === 0) {
    console.log('  No messages in history.')
    console.log()
    return
  }

  console.log(`  Total messages: ${formatNumber(entries.length)}`)
  console.log(`  Total tokens:   ${formatNumber(runningTotal)}`)
  console.log()

  const totalTokens = runningTotal
  console.log(
    `  ${'Role'.padEnd(12)} ${'Count'.padStart(6)} ${'Tokens'.padStart(10)} ${'%'.padStart(7)} ${'Avg'.padStart(8)} ${'Min'.padStart(8)} ${'Max'.padStart(8)}`,
  )
  console.log(
    `  ${'─'.repeat(12)} ${'─'.repeat(6)} ${'─'.repeat(10)} ${'─'.repeat(7)} ${'─'.repeat(8)} ${'─'.repeat(8)} ${'─'.repeat(8)}`,
  )

  const roleOrder = ['system', 'user', 'assistant', 'tool']
  for (const role of roleOrder) {
    const stats = roles.get(role)
    if (!stats) continue
    const pct = totalTokens > 0 ? (stats.totalTokens / totalTokens) * 100 : 0
    console.log(
      `  ${role.padEnd(12)} ${String(stats.count).padStart(6)} ${formatNumber(stats.totalTokens).padStart(10)} ${pct.toFixed(1).padStart(6)}% ${formatNumber(Math.round(stats.totalTokens / stats.count)).padStart(8)} ${formatNumber(Math.round(stats.minTokens === Infinity ? 0 : stats.minTokens)).padStart(8)} ${formatNumber(Math.round(stats.maxTokens)).padStart(8)}`,
    )
  }
  console.log()

  // Token Efficiency Ratio
  const toolTokens = roles.get('tool')?.totalTokens ?? 0
  const ter = totalTokens > 0 ? toolTokens / totalTokens : 0
  console.log(`  Token Efficiency Ratio: ${(ter * 100).toFixed(1)}% of context is tool output`)
  if (ter > 0.6) {
    console.log('  ⚠️  TER > 60% — tool outputs dominate. Consider truncation.')
  } else if (ter > 0.4) {
    console.log('  ⚡ TER > 40% — significant tool output. Monitor.')
  } else {
    console.log('  ✅ TER within acceptable range.')
  }
  console.log()

  // Timeline
  if (verbose && steps.length > 0) {
    console.log(`  ${header('Timeline (every 5th message)')}`)
    console.log()
    console.log(
      `  ${'#'.padStart(4)} ${'Role'.padEnd(12)} ${'Tokens'.padStart(8)} ${'Running'.padStart(10)}`,
    )
    console.log(`  ${'─'.repeat(4)} ${'─'.repeat(12)} ${'─'.repeat(8)} ${'─'.repeat(10)}`)

    const every = Math.max(1, Math.floor(steps.length / 20))
    for (let i = 0; i < steps.length; i += every) {
      const s = steps[i]!
      console.log(
        `  ${String(s.idx).padStart(4)} ${s.role.padEnd(12)} ${formatNumber(s.tokens).padStart(8)} ${formatBytes(s.running).padStart(10)}`,
      )
    }

    // Last entry
    const last = steps[steps.length - 1]!
    if (last.idx % every !== 0) {
      console.log(
        `  ${String(last.idx).padStart(4)} ${last.role.padEnd(12)} ${formatNumber(last.tokens).padStart(8)} ${formatBytes(last.running).padStart(10)}`,
      )
    }
    console.log()
  }
}

// Main
function main(): void {
  const args = process.argv.slice(2)
  let verbose = false
  let historyMode = false
  let filePath: string | undefined

  for (const arg of args) {
    if (arg === '--verbose' || arg === '-v') {
      verbose = true
    } else if (arg === '--history') {
      historyMode = true
    } else if (!arg.startsWith('-')) {
      filePath = arg
    }
  }

  const defaultDir = historyMode ? 'sessions/history' : 'sessions/metrics'

  // Resolve files to analyze
  const files: string[] = []
  if (filePath) {
    files.push(filePath)
  } else {
    const dir = resolve(defaultDir)
    try {
      const entries = readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.jsonl')) {
          files.push(resolve(dir, entry.name))
        }
      }
    } catch {
      console.error(`No arguments provided and "${dir}/" does not exist or is not readable.`)
      console.error(`Usage: pnpm analyze:metrics [--history] [--verbose] [<file.jsonl>]`)
      process.exit(1)
    }

    if (files.length === 0) {
      console.log(`No .jsonl files found in "${dir}/".`)
      process.exit(0)
    }
  }

  // Analyze each file
  for (let i = 0; i < files.length; i++) {
    const f = files[i]!

    if (files.length > 1) {
      console.log(`\n${'═'.repeat(80)}`)
      console.log(`  File: ${f}`)
      console.log(`${'═'.repeat(80)}`)
    }

    if (historyMode) {
      let entries: HistoryEntry[]
      try {
        entries = parseHistoryFile(f)
      } catch (err) {
        console.error(`Error reading "${f}":`, err instanceof Error ? err.message : String(err))
        if (files.length === 1) process.exit(1)
        continue
      }
      analyzeHistory(entries, verbose)
    } else {
      let entries: Entry[]
      try {
        entries = parseMetricsFile(f)
      } catch (err) {
        console.error(`Error reading "${f}":`, err instanceof Error ? err.message : String(err))
        if (files.length === 1) process.exit(1)
        continue
      }
      analyze(entries, verbose)
    }
  }
}

main()
