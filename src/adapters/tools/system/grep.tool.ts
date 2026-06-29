import { createReadStream } from 'node:fs'
import { opendir } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { extname, resolve } from 'node:path'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'
import { BLOCKED_SYSTEM_PREFIXES, HIDDEN_DIRS } from '@/core/tool/patterns.js'

const DEFAULT_MAX_RESULTS = 50

interface GrepArgs {
  pattern: string
  path: string
  include: string
  maxResults: number
}

interface Match {
  file: string
  line: number
  content: string
}

export class GrepTool implements Tool {
  readonly name = ToolName.GREP
  readonly description = ToolDescription.GREP
  readonly parameters: ToolParameters = {
    properties: {
      pattern: {
        type: 'string',
        description: 'Regex pattern to search for.',
      },
      path: {
        type: 'string',
        description: 'Directory to search in. Defaults to the current working directory.',
      },
      include: {
        type: 'string',
        description:
          'Glob pattern to filter files (e.g. "*.ts", "*.{ts,js,tsx}"). Defaults to all files.',
      },
      maxResults: {
        type: 'number',
        description: `Maximum number of matches to return. Default ${DEFAULT_MAX_RESULTS}.`,
        default: DEFAULT_MAX_RESULTS,
      },
    },
    required: ['pattern'],
  }

  validate(args: Record<string, unknown>): ValidationResult<GrepArgs> {
    const pattern = args['pattern']
    if (typeof pattern !== 'string' || pattern.length === 0) {
      return { ok: false, error: '"pattern" must be a non-empty string' }
    }

    const pathRaw = args['path']
    let path: string
    if (pathRaw === undefined) {
      path = process.cwd()
    } else if (typeof pathRaw !== 'string' || pathRaw.length === 0) {
      return { ok: false, error: '"path" must be a non-empty string' }
    } else {
      path = resolve(pathRaw)
    }

    const includeRaw = args['include']
    const include = typeof includeRaw === 'string' ? includeRaw : '**/*'

    const maxResultsRaw = args['maxResults']
    let maxResults: number
    if (maxResultsRaw === undefined) {
      maxResults = DEFAULT_MAX_RESULTS
    } else if (
      typeof maxResultsRaw !== 'number' ||
      !Number.isFinite(maxResultsRaw) ||
      maxResultsRaw <= 0
    ) {
      return { ok: false, error: '"maxResults" must be a positive finite number' }
    } else if (maxResultsRaw > 200) {
      return { ok: false, error: '"maxResults" must be <= 200' }
    } else {
      maxResults = maxResultsRaw
    }

    return { ok: true, args: { pattern, path, include, maxResults } }
  }

  safe(args: GrepArgs): ValidationResult<GrepArgs> {
    for (const prefix of BLOCKED_SYSTEM_PREFIXES) {
      if (args.path.startsWith(prefix)) {
        return { ok: false, error: `Searching in system path '${args.path}' is blocked` }
      }
    }
    return { ok: true, args }
  }

  async execute(
    args: Record<string, unknown>,
    toolCallId: string,
    signal?: AbortSignal,
  ): Promise<ToolResult> {
    const validation = this.validate(args)
    if (!validation.ok) {
      return { toolCallId, output: `Error: ${validation.error}` }
    }
    const safety = this.safe(validation.args)
    if (!safety.ok) {
      return { toolCallId, output: `Error: ${safety.error}` }
    }
    return this.run(safety.args, toolCallId, signal)
  }

  private async run(
    args: GrepArgs,
    toolCallId: string,
    _signal?: AbortSignal,
  ): Promise<ToolResult> {
    let regex: RegExp
    try {
      regex = new RegExp(args.pattern, 'g')
    } catch {
      return { toolCallId, output: `Error: invalid regex pattern "${args.pattern}"` }
    }

    try {
      const matches: Match[] = []
      const includeExts = args.include !== '**/*' ? this.parseIncludeExts(args.include) : null
      await this.walkDir(args.path, includeExts, regex, args.maxResults, matches)

      if (matches.length === 0) {
        return { toolCallId, output: 'No matches found.' }
      }

      const output = matches.map((m) => `${m.file}:${m.line}:${m.content.trimEnd()}`).join('\n')
      return { toolCallId, output }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { toolCallId, output: `Error: ${message}` }
    }
  }

  private parseIncludeExts(include: string): string[] | null {
    const ext = include.replace('**/*', '').replace('*', '')
    if (!ext) return null
    return ext.split(',').map((e) => e.trim())
  }

  private shouldSkip(entryName: string): boolean {
    return HIDDEN_DIRS.includes(entryName)
  }

  private async walkDir(
    dirPath: string,
    includeExts: string[] | null,
    regex: RegExp,
    max: number,
    matches: Match[],
  ): Promise<void> {
    const dir = await opendir(dirPath)

    for await (const entry of dir) {
      if (matches.length >= max) break
      if (this.shouldSkip(entry.name)) continue

      const fullPath = resolve(dirPath, entry.name)

      if (entry.isDirectory()) {
        await this.walkDir(fullPath, includeExts, regex, max, matches)
      } else if (entry.isFile()) {
        if (includeExts && !includeExts.includes(extname(fullPath))) continue
        await this.searchFile(fullPath, regex, max - matches.length, matches)
      }
    }
  }

  private async searchFile(
    filePath: string,
    regex: RegExp,
    max: number,
    matches: Match[],
  ): Promise<void> {
    const stream = createReadStream(filePath, { encoding: 'utf-8' })
    const rl = createInterface({ input: stream, crlfDelay: Infinity })

    let lineNum = 0
    for await (const line of rl) {
      lineNum++
      if (matches.length >= max) break
      regex.lastIndex = 0
      if (regex.test(line)) {
        matches.push({ file: filePath, line: lineNum, content: line })
      }
    }

    stream.destroy()
    rl.close()
  }
}
