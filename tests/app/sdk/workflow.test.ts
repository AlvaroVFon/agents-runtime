import { describe, it, mock, afterEach } from 'node:test'
import assert from 'node:assert'

import { Workflow } from '@/app/sdk/workflow.js'
import { Wire } from '@/wire/wire.js'
import { Runtime } from '@core/runtime/runtime.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import type { RuntimeResult } from '@core/runtime/runtime_interfaces.js'
import type { Tool } from '@core/tool/tool_interface.js'
import type { Agent } from '@core/agent/agent_interface.js'
import { AgentName } from '@core/agent/agent_types.js'

function stubRuntimeResult(overrides: Partial<RuntimeResult> = {}): RuntimeResult {
  return {
    output: 'mock output',
    stopReason: StopReason.COMPLETED,
    iterations: 1,
    toolCallsExecuted: 0,
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    durationMs: 10,
    ...overrides,
  }
}

function stubRuntime(): Runtime {
  const finishResult = stubRuntimeResult()
  return {
    start(_agentName: string, _task: string, _modelId?: string): void {},
    async step() {
      return {
        shouldContinue: false,
        stopReason: StopReason.COMPLETED,
        iteration: 1,
        response: {
          content: 'mock output',
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          finishReason: 'stop' as const,
          modelId: 'test',
        },
        toolResults: [],
      }
    },
    finish(_stopReason: StopReason, _output: string) {
      return finishResult
    },
    stop() {
      return stubRuntimeResult({ output: '', stopReason: StopReason.CANCELLED })
    },
    get parsedOutput() {
      return null
    },
    get sessionId() {
      return 'test-session'
    },
  } as unknown as Runtime
}

describe('Workflow', () => {
  afterEach(() => {
    mock.reset()
  })

  it('constructs with default config', () => {
    const wf = new Workflow()
    assert.ok(wf instanceof Workflow)
  })

  it('constructs with model override', () => {
    const wf = new Workflow({ model: 'gpt-4' })
    assert.ok(wf instanceof Workflow)
  })

  it('run() returns WorkflowResult with ok:true on success', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

    const wf = new Workflow()
    const result = await wf.run(AgentName.BUILDER, 'do something')

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.strictEqual(result.output, 'mock output')
      assert.strictEqual(result.stopReason, StopReason.COMPLETED)
      assert.strictEqual(result.iterations, 1)
      assert.strictEqual(result.durationMs, 10)
    }
  })

  it('run() returns WorkflowResult with ok:false when agent not found', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.start = () => {
        throw new Error("Agent 'unknown' not found")
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.run(AgentName.CLASSIFIER, 'task')

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error.includes('unknown'))
    }
  })

  it('run() returns WorkflowResult with ok:false on execution error', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      throw new Error('Runtime creation failed')
    })

    const wf = new Workflow()
    const result = await wf.run(AgentName.EXPLORER, 'task')

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error.includes('Runtime creation failed'))
    }
  })

  describe('route()', () => {
    it('returns error when routes is empty', async () => {
      const wf = new Workflow()
      const result = await wf.route('do something', {
        routes: {},
        fallback: AgentName.EXPLORER,
      })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error)
      }
    })

    it('works without config using default routes from registered agents', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const wf = new Workflow()
      const result = await wf.route('security audit task')

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.output, 'mock output')
      }
    })

    it('works with explicit config', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const wf = new Workflow()
      const result = await wf.route('security audit task', {
        routes: { security: AgentName.REVIEWER, feature: AgentName.BUILDER },
        fallback: AgentName.EXPLORER,
      })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.output, 'mock output')
        assert.strictEqual(result.stopReason, StopReason.COMPLETED)
      }
    })

    it('passes task context to the runtime', async () => {
      let capturedTask = ''
      mock.method(Wire.prototype, 'createRuntime', () => {
        const rt = stubRuntime()
        const origStart = rt.start
        rt.start = (_agentName: string, task: string) => {
          capturedTask = task
          origStart.call(rt, _agentName, task)
        }
        return rt
      })

      const wf = new Workflow()
      await wf.route('my-test-context-task', {
        routes: { feature: AgentName.BUILDER },
        fallback: AgentName.EXPLORER,
      })

      assert.strictEqual(capturedTask, 'my-test-context-task')
    })

    it('uses classifier agent name from config', async () => {
      let capturedAgent = ''
      mock.method(Wire.prototype, 'createRuntime', () => {
        const rt = stubRuntime()
        rt.start = (agentName: string) => {
          capturedAgent = agentName
        }
        return rt
      })

      const wf = new Workflow()
      await wf.route('task', {
        classifier: AgentName.REVIEWER,
        routes: { feature: AgentName.BUILDER },
        fallback: AgentName.EXPLORER,
      })

      assert.strictEqual(capturedAgent, AgentName.REVIEWER)
    })

    it('returns WorkflowResult with ok:false when execution fails', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => {
        throw new Error('Route execution failed')
      })

      const wf = new Workflow()
      const result = await wf.route('task', {
        routes: { feature: AgentName.BUILDER },
        fallback: AgentName.EXPLORER,
      })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('Route execution failed'))
      }
    })
  })

  describe('orchestrate()', () => {
    it('returns error when workers list is empty', async () => {
      const wf = new Workflow()
      const result = await wf.orchestrate('do something', {
        workers: [],
      })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error)
      }
    })

    it('works without config using default workers from registered agents', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const wf = new Workflow()
      const result = await wf.orchestrate('complex task')

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.output, 'mock output')
      }
    })

    it('works with explicit workers', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const wf = new Workflow()
      const result = await wf.orchestrate('complex task', {
        workers: [AgentName.EXPLORER, AgentName.BUILDER],
      })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.output, 'mock output')
        assert.strictEqual(result.stopReason, StopReason.COMPLETED)
      }
    })

    it('returns synthesized result output', async () => {
      const customOutput = 'Synthesized result from workers'
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const rt = stubRuntime()
      rt.finish = (_stopReason: StopReason, _output: string) => {
        return stubRuntimeResult({ output: customOutput })
      }
      mock.method(Wire.prototype, 'createRuntime', () => rt)

      const wf = new Workflow()
      const result = await wf.orchestrate('complex task', {
        workers: [AgentName.EXPLORER, AgentName.BUILDER],
      })

      assert.strictEqual(result.ok, true)
      if (result.ok) {
        assert.strictEqual(result.output, customOutput)
      }
    })

    it('respects maxReviewCycles config', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

      const wf = new Workflow()
      const result = await wf.orchestrate('task', {
        workers: [AgentName.EXPLORER],
        maxReviewCycles: 5,
      })

      assert.strictEqual(result.ok, true)
    })

    it('uses custom orchestrator agent name from config', async () => {
      let capturedAgent = ''
      mock.method(Wire.prototype, 'createRuntime', () => {
        const rt = stubRuntime()
        rt.start = (agentName: string) => {
          capturedAgent = agentName
        }
        return rt
      })

      const wf = new Workflow()
      await wf.orchestrate('task', {
        orchestrator: AgentName.REVIEWER,
        workers: [AgentName.EXPLORER],
      })

      assert.strictEqual(capturedAgent, AgentName.REVIEWER)
    })

    it('returns WorkflowResult with ok:false when delegation fails', async () => {
      mock.method(Wire.prototype, 'createRuntime', () => {
        throw new Error('Orchestrate execution failed')
      })

      const wf = new Workflow()
      const result = await wf.orchestrate('task', {
        workers: [AgentName.EXPLORER],
      })

      assert.strictEqual(result.ok, false)
      if (!result.ok) {
        assert.ok(result.error.includes('Orchestrate execution failed'))
      }
    })

    it('creates orchestrator with delegate_agent and system tools', async () => {
      let capturedTools: Tool[] = []
      mock.method(Wire.prototype, 'createRuntime', function (_extraAgents?: Agent[]) {
        if (_extraAgents && _extraAgents.length > 0) {
          const agent = _extraAgents[0]
          if (agent) {
            capturedTools = agent.tools
          }
        }
        return stubRuntime()
      })

      const wf = new Workflow()
      await wf.orchestrate('task', {
        workers: [AgentName.EXPLORER, AgentName.BUILDER],
      })

      const toolNames = capturedTools.map((t) => t.name)
      assert.ok(toolNames.includes('delegate_agent'), 'should have delegate_agent tool')
      assert.ok(toolNames.includes('read_file'), 'should have read_file tool')
      assert.ok(toolNames.includes('list_dir'), 'should have list_dir tool')
      assert.ok(toolNames.includes('grep'), 'should have grep tool')
      assert.ok(toolNames.includes('bash'), 'should have bash tool')
    })
  })
})
describe('parallel()', () => {
  it('returns error for empty tasks array', async () => {
    const wf = new Workflow()
    const result = await wf.parallel([])
    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error)
    }
  })

  it('works with a single task', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

    const wf = new Workflow()
    const result = await wf.parallel([{ agentName: AgentName.EXPLORER, task: 'do something' }])

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.ok(result.output)
      assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    }
  })

  it('executes multiple tasks concurrently and returns combined results', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

    const wf = new Workflow()
    const result = await wf.parallel([
      { agentName: AgentName.EXPLORER, task: 'task A' },
      { agentName: AgentName.BUILDER, task: 'task B' },
    ])

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.ok(result.output.includes('Task 1:') && result.output.includes('Task 2:'))
      assert.strictEqual(result.stopReason, StopReason.COMPLETED)
    }
  })

  it('returns error on first task failure (fail-fast)', async () => {
    let callCount = 0
    mock.method(Wire.prototype, 'createRuntime', () => {
      callCount++
      if (callCount === 2) {
        throw new Error('Task 2 runtime creation failed')
      }
      return stubRuntime()
    })

    const wf = new Workflow()
    const result = await wf.parallel([
      { agentName: AgentName.EXPLORER, task: 'task A' },
      { agentName: AgentName.BUILDER, task: 'task B' },
    ])

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.ok(result.error)
    }
  })

  it('creates independent Runtime per task', async () => {
    const runtimeInstances: unknown[] = []
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      runtimeInstances.push(rt)
      return rt
    })

    const wf = new Workflow()
    await wf.parallel([
      { agentName: AgentName.EXPLORER, task: 'task A' },
      { agentName: AgentName.BUILDER, task: 'task B' },
      { agentName: AgentName.REVIEWER, task: 'task C' },
    ])

    assert.strictEqual(runtimeInstances.length, 3)
    assert.notStrictEqual(runtimeInstances[0], runtimeInstances[1])
    assert.notStrictEqual(runtimeInstances[1], runtimeInstances[2])
  })

  it('respects modelId override per task', async () => {
    const capturedModelIds: string[] = []
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      const origStart = rt.start.bind(rt)
      rt.start = (_agentName: string, _task: string, modelId?: string) => {
        capturedModelIds.push(modelId ?? '')
        return origStart(_agentName, _task, modelId)
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.parallel([
      { agentName: AgentName.EXPLORER, task: 'task A', modelId: 'gpt-4' },
      { agentName: AgentName.BUILDER, task: 'task B' },
      { agentName: AgentName.REVIEWER, task: 'task C', modelId: 'claude-3' },
    ])

    assert.strictEqual(result.ok, true)
    assert.strictEqual(capturedModelIds[0], 'gpt-4')
    assert.strictEqual(capturedModelIds[1], '')
    assert.strictEqual(capturedModelIds[2], 'claude-3')
  })
})

describe('chain()', () => {
  it('returns error for empty steps array', async () => {
    const wf = new Workflow()
    const result = await wf.chain([])

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.strictEqual(result.step, 0)
      assert.ok(result.error)
    }
  })

  it('works with a single step', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => stubRuntime())

    const wf = new Workflow()
    const result = await wf.chain([{ agentName: AgentName.EXPLORER, task: 'analyze' }])

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.strictEqual(result.steps.length, 1)
      const step = result.steps[0]!
      assert.strictEqual(step.agent, AgentName.EXPLORER)
      assert.strictEqual(step.task, 'analyze')
      assert.strictEqual(step.output, 'mock output')
    }
  })

  it('executes multiple steps sequentially passing context', async () => {
    let callCount = 0
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.finish = (_stopReason: StopReason, _output: string) => {
        callCount++
        return stubRuntimeResult({ output: `step-${callCount}-result` })
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.chain([
      { agentName: AgentName.EXPLORER, task: 'first task' },
      { agentName: AgentName.BUILDER, task: 'second task' },
    ])

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.strictEqual(result.steps.length, 2)
      assert.strictEqual(result.output, 'step-2-result')
      assert.strictEqual(result.steps[0]!.output, 'step-1-result')
      assert.strictEqual(result.steps[1]!.output, 'step-2-result')
      assert.strictEqual(result.durationMs, 20)
    }
  })

  it('passes previous output as context to next step', async () => {
    let capturedTask = ''
    let stepIndex = 0
    mock.method(Wire.prototype, 'createRuntime', () => {
      stepIndex++
      const rt = stubRuntime()
      rt.finish = (_stopReason: StopReason, _output: string) => {
        return stubRuntimeResult({ output: stepIndex === 1 ? 'analysis-result' : 'build-result' })
      }
      const origStart = rt.start
      rt.start = (_agentName: string, task: string) => {
        if (stepIndex === 2) capturedTask = task
        origStart.call(rt, _agentName, task)
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.chain([
      { agentName: AgentName.EXPLORER, task: 'analyze' },
      { agentName: AgentName.BUILDER, task: 'build' },
    ])

    assert.strictEqual(result.ok, true)
    assert.ok(capturedTask.includes('analysis-result'), 'should include previous output')
    assert.ok(capturedTask.includes('build'), 'should include the step task')
  })

  it('fail-fast on step error', async () => {
    let callCount = 0
    mock.method(Wire.prototype, 'createRuntime', () => {
      callCount++
      if (callCount === 2) {
        throw new Error('Step 2 exploded')
      }
      return stubRuntime()
    })

    const wf = new Workflow()
    const result = await wf.chain([
      { agentName: AgentName.EXPLORER, task: 'step 1' },
      { agentName: AgentName.BUILDER, task: 'step 2' },
      { agentName: AgentName.REVIEWER, task: 'step 3' },
    ])

    assert.strictEqual(result.ok, false)
    if (!result.ok) {
      assert.strictEqual(result.step, 1)
      assert.ok(result.error.includes('Step 2 exploded'))
    }
  })

  it('creates independent Runtime per step', async () => {
    const runtimes: unknown[] = []
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      runtimes.push(rt)
      return rt
    })

    const wf = new Workflow()
    const result = await wf.chain([
      { agentName: AgentName.EXPLORER, task: 'task A' },
      { agentName: AgentName.BUILDER, task: 'task B' },
      { agentName: AgentName.REVIEWER, task: 'task C' },
    ])

    assert.strictEqual(result.ok, true)
    assert.strictEqual(runtimes.length, 3)
    assert.notStrictEqual(runtimes[0], runtimes[1])
    assert.notStrictEqual(runtimes[1], runtimes[2])
  })
})

describe('parsed output', () => {
  it('run() returns parsed field for reviewer agent', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.finish = () => {
        return stubRuntimeResult({
          output: JSON.stringify({ reasoning: 'looks good', approved: true, issues: [] }),
        })
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.run(AgentName.REVIEWER, 'review task')

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      assert.strictEqual(result.parsed.reasoning, 'looks good')
      const review = result.parsed as unknown as Record<string, unknown>
      assert.strictEqual(review.approved, true)
    }
  })

  it('route() returns parsed as RouteOutput', async () => {
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.finish = () => {
        return stubRuntimeResult({
          output: JSON.stringify({
            reasoning: 'routing to security',
            category: 'security',
            targetAgent: 'reviewer',
            task: 'audit auth',
            result: 'done',
          }),
        })
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.route('audit auth', {
      routes: { security: AgentName.REVIEWER },
      fallback: AgentName.EXPLORER,
    })

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      const parsed = result.parsed as unknown as Record<string, unknown>
      assert.strictEqual(parsed.category, 'security')
      assert.strictEqual(parsed.targetAgent, 'reviewer')
    }
  })

  it('chain() returns parsed field on each step result', async () => {
    const outputs = [
      JSON.stringify({ reasoning: 'analysis done', summary: 'found issues', keyFindings: ['bug'] }),
      JSON.stringify({ reasoning: 'build done', summary: 'refactored', keyFindings: [] }),
    ]
    let idx = 0
    mock.method(Wire.prototype, 'createRuntime', () => {
      const rt = stubRuntime()
      rt.finish = (_stopReason: StopReason, _output: string) => {
        const out = outputs[idx]!
        idx++
        return stubRuntimeResult({ output: out })
      }
      return rt
    })

    const wf = new Workflow()
    const result = await wf.chain([
      { agentName: AgentName.EXPLORER, task: 'analyze' },
      { agentName: AgentName.BUILDER, task: 'build' },
    ])

    assert.strictEqual(result.ok, true)
    if (result.ok) {
      const s0 = result.steps[0]!.parsed as unknown as Record<string, unknown>
      const s1 = result.steps[1]!.parsed as unknown as Record<string, unknown>
      assert.strictEqual(s0.summary, 'found issues')
      assert.strictEqual(s1.summary, 'refactored')
      const finalParsed = result.parsed as unknown as Record<string, unknown>
      assert.strictEqual(finalParsed.summary, 'refactored')
    }
  })
})
