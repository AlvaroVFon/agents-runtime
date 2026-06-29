import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import type { Tool } from '@/core/tool/tool.js'
import type { ToolParameters, ToolResult, ValidationResult } from '@/core/tool/types.js'
import { ToolDescription, ToolName } from '@/core/tool/tool_definitions.js'
import { DESTRUCTIVE_BASH_PATTERNS } from '@/core/tool/patterns.js'

const execAsync = promisify(exec)

const DEFAULT_TIMEOUT_MS = 30_000
const MAX_TIMEOUT_MS = 300_000
const MAX_BUFFER = 1_048_576

interface BashArgs {
  command: string
  cwd: string
  timeout_ms: number
}

export class BashTool implements Tool {
  readonly name = ToolName.BASH
  readonly description = ToolDescription.BASH
  readonly parameters: ToolParameters = {
    properties: {
      command: {
        type: 'string',
        description: 'Shell command to execute.',
      },
      cwd: {
        type: 'string',
        description:
          'Working directory for the command. Defaults to the current working directory.',
      },
      timeout_ms: {
        type: 'number',
        description: `Maximum execution time in milliseconds. Default ${DEFAULT_TIMEOUT_MS}, max ${MAX_TIMEOUT_MS}.`,
        default: DEFAULT_TIMEOUT_MS,
      },
    },
    required: ['command'],
  }

  validate(args: Record<string, unknown>): ValidationResult<BashArgs> {
    const command = args['command']
    if (typeof command !== 'string' || command.length === 0) {
      return { ok: false, error: '"command" must be a non-empty string' }
    }

    const cwdRaw = args['cwd']
    let cwd: string
    if (cwdRaw === undefined) {
      cwd = process.cwd()
    } else if (typeof cwdRaw !== 'string' || cwdRaw.length === 0) {
      return { ok: false, error: '"cwd" must be a non-empty string' }
    } else {
      cwd = cwdRaw
    }

    const timeoutRaw = args['timeout_ms']
    let timeout: number
    if (timeoutRaw === undefined) {
      timeout = DEFAULT_TIMEOUT_MS
    } else if (typeof timeoutRaw !== 'number' || !Number.isFinite(timeoutRaw) || timeoutRaw <= 0) {
      return { ok: false, error: '"timeout_ms" must be a positive finite number' }
    } else if (timeoutRaw > MAX_TIMEOUT_MS) {
      return { ok: false, error: `"timeout_ms" must be <= ${MAX_TIMEOUT_MS}` }
    } else {
      timeout = timeoutRaw
    }

    return { ok: true, args: { command, cwd, timeout_ms: timeout } }
  }

  safe(args: BashArgs): ValidationResult<BashArgs> {
    for (const { regex, message } of DESTRUCTIVE_BASH_PATTERNS) {
      if (regex.test(args.command)) {
        return { ok: false, error: message }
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

  private async run(args: BashArgs, toolCallId: string, signal?: AbortSignal): Promise<ToolResult> {
    const combinedSignal = signal
      ? AbortSignal.any([AbortSignal.timeout(args.timeout_ms), signal])
      : AbortSignal.timeout(args.timeout_ms)
    try {
      const { stdout, stderr } = await execAsync(args.command, {
        cwd: args.cwd,
        maxBuffer: MAX_BUFFER,
        signal: combinedSignal,
      })
      return { toolCallId, output: JSON.stringify({ stdout, stderr, exitCode: 0 }) }
    } catch (err) {
      const timeoutResult = this.handleTimeout(err, args.timeout_ms, toolCallId)
      if (timeoutResult) return timeoutResult
      return this.handleError(err, toolCallId)
    }
  }

  private handleTimeout(err: unknown, timeoutMs: number, toolCallId: string): ToolResult | null {
    if (
      err &&
      typeof err === 'object' &&
      'name' in err &&
      (err as { name: string }).name === 'AbortError'
    ) {
      return { toolCallId, output: `Error: command timed out after ${timeoutMs}ms` }
    }
    return null
  }

  private handleError(err: unknown, toolCallId: string): ToolResult {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      typeof (err as { code: unknown }).code === 'number'
    ) {
      const e = err as { code: number; stdout?: string; stderr?: string }
      return {
        toolCallId,
        output: JSON.stringify({
          stdout: e.stdout ?? '',
          stderr: e.stderr ?? '',
          exitCode: e.code,
        }),
      }
    }
    const message = err instanceof Error ? err.message : String(err)
    return { toolCallId, output: `Error: ${message}` }
  }
}
