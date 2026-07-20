#!/usr/bin/env pnpm tsx
/**
 * analyze_metrics.ts — Tool output analysis from metrics JSONL files.
 *
 * Usage:
 *   pnpm analyze:metrics                              # analyze all sessions/metrics/*.jsonl
 *   pnpm analyze:metrics sessions/metrics/<file>.jsonl # analyze one file
 *   pnpm analyze:metrics --verbose                     # detailed output
 *
 * Reads metrics JSONL files produced by InMemoryMetrics.flush() and
 * generates a report identifying which tools produce the most context output.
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

// Main
function main(): void {
  const args = process.argv.slice(2)
  let verbose = false
  let filePath: string | undefined

  for (const arg of args) {
    if (arg === '--verbose' || arg === '-v') {
      verbose = true
    } else if (!arg.startsWith('-')) {
      filePath = arg
    }
  }

  // Resolve files to analyze
  const files: string[] = []
  if (filePath) {
    files.push(filePath)
  } else {
    const metricsDir = resolve('sessions/metrics')
    try {
      const entries = readdirSync(metricsDir, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.jsonl')) {
          files.push(resolve(metricsDir, entry.name))
        }
      }
    } catch {
      console.error(`No arguments provided and "${metricsDir}/" does not exist or is not readable.`)
      console.error('Usage: pnpm analyze:metrics [--verbose] [<metrics-file.jsonl>]')
      process.exit(1)
    }

    if (files.length === 0) {
      console.log(`No .jsonl files found in "${metricsDir}/".`)
      process.exit(0)
    }
  }

  // Analyze each file
  for (let i = 0; i < files.length; i++) {
    const f = files[i]!
    let entries: Entry[]
    try {
      entries = parseMetricsFile(f)
    } catch (err) {
      console.error(`Error reading "${f}":`, err instanceof Error ? err.message : String(err))
      if (files.length === 1) process.exit(1)
      continue
    }

    if (files.length > 1) {
      console.log(`\n${'═'.repeat(80)}`)
      console.log(`  File: ${f}`)
      console.log(`${'═'.repeat(80)}`)
    }

    analyze(entries, verbose)
  }
}

main()
