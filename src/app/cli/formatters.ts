import type { RuntimeResult, RuntimeState } from '@core/runtime/runtime_interfaces.js'

export class ResultFormatter {
  private SEPARATOR = '─'.repeat(72)

  runHeader(agent: string, model: string, task: string): string {
    const truncated = task.length > 80 ? `${task.slice(0, 80)}…` : task
    return `\nStarting run\n  agent: ${agent}\n  model: ${model}\n  task:  ${truncated}\n`
  }

  result(result: RuntimeResult): string {
    const seconds = (result.durationMs / 1000).toFixed(2)
    const tokens = result.usage.totalTokens.toLocaleString('en-US')
    return [
      '',
      this.SEPARATOR,
      '  RESULT',
      this.SEPARATOR,
      `  Stop reason:   ${result.stopReason}`,
      `  Iterations:    ${result.iterations}`,
      `  Tool calls:    ${result.toolCallsExecuted}`,
      `  Tokens used:   ${tokens} (prompt ${result.usage.promptTokens.toLocaleString('en-US')} / completion ${result.usage.completionTokens.toLocaleString('en-US')})`,
      `  Duration:      ${seconds}s`,
      this.SEPARATOR,
      '',
      result.output,
      '',
    ].join('\n')
  }

  state(state: RuntimeState): string {
    const elapsed =
      state.startTime !== null ? ((Date.now() - state.startTime) / 1000).toFixed(2) : '—'
    return [
      '',
      this.SEPARATOR,
      '  STATE',
      this.SEPARATOR,
      `  Status:          ${state.status}`,
      `  Agent:           ${state.agentName ?? '—'}`,
      `  Model:           ${state.modelId ?? '—'}`,
      `  Iteration:       ${state.currentIteration}`,
      `  Tool calls:      ${state.toolCallsExecuted}`,
      `  Elapsed:         ${elapsed}s`,
      this.SEPARATOR,
    ].join('\n')
  }
}
