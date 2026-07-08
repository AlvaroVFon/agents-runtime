import { describe, it, mock, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'

import { DelegateAgentTool } from '@core/tool/delegate_agent_tool.js'
import type { RuntimeFactory } from '@core/tool/runtime_factory_interface.js'
import type { Runtime } from '@core/runtime/runtime.js'
import type { RuntimeResult } from '@core/runtime/runtime_interfaces.js'
import { StopReason } from '@core/runtime/runtime_interfaces.js'
import { ToolName } from '@core/tool/tool_types.js'
import { ToolsWire } from '@/wire/tools_wire.js'
import type { Tool } from '@core/tool/tool_interface.js'
import { AgentsWire } from '@/wire/agents_wire.js'
import { ToolDescription } from '@core/tool/tool_types.js'
import { AgentName } from '@core/agent/agent_types.js'

function stubRuntimeResult(overrides: Partial<RuntimeResult> = {}): RuntimeResult {
  return {
    output: 'delegated task result',
    stopReason: StopReason.COMPLETED,
    iterations: 1,
    toolCallsExecuted: 0,
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    durationMs: 10,
    ...overrides,
  }
}

function stubRuntime(): Runtime {
  return {
    start(_agentName: string, _task: string, _modelId?: string): void {},
    async step() {
      return {
        shouldContinue: false,
        stopReason: StopReason.COMPLETED,
        iteration: 1,
        response: {
          content: 'delegated task result',
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
          finishReason: 'stop' as const,
          modelId: 'test',
        },
        toolResults: [],
      }
    },
    finish(_stopReason: StopReason, _output: string) {
      return stubRuntimeResult()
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

describe('DelegateAgentTool', () => {
  let mockFactory: RuntimeFactory
  let tool: DelegateAgentTool

  beforeEach(() => {
    mockFactory = { createRuntime: () => stubRuntime() }
    tool = new DelegateAgentTool(mockFactory)
  })

  afterEach(() => {
    mock.reset()
  })

  describe('metadata', () => {
    it('exposes name, description, and parameters', () => {
      assert.strictEqual(tool.name, ToolName.DELEGATE_AGENT)
      assert.ok(tool.description.length > 0)
      assert.ok(tool.parameters.properties['agentName'])
      assert.ok(tool.parameters.properties['task'])
      assert.ok(Array.isArray(tool.parameters.required))
      assert.ok(tool.parameters.required!.includes('agentName'))
      assert.ok(tool.parameters.required!.includes('task'))
    })
  })

  describe('execute — success', () => {
    it('delegates to an agent and returns output', async () => {
      const result = await tool.execute(
        { agentName: 'builder', task: 'summarise this document' },
        'call_1',
      )

      assert.strictEqual(result.toolCallId, 'call_1')
      assert.strictEqual(result.output, 'delegated task result')
    })

    it('creates a fresh Runtime via factory for each delegation', async () => {
      let createCount = 0
      mockFactory.createRuntime = () => {
        createCount++
        return stubRuntime()
      }
      tool = new DelegateAgentTool(mockFactory)

      await tool.execute({ agentName: 'builder', task: 'task 1' }, 'call_1')
      await tool.execute({ agentName: 'builder', task: 'task 2' }, 'call_2')

      assert.strictEqual(createCount, 2)
    })

    it('passes optional context to the agent task', async () => {
      const result = await tool.execute(
        { agentName: 'builder', task: 'review this', context: 'Previous step: analysis complete' },
        'call_3',
      )

      assert.strictEqual(result.toolCallId, 'call_3')
      assert.ok(result.output.length > 0)
    })
  })

  describe('execute — error handling', () => {
    it('returns error when agentName is empty', async () => {
      const result = await tool.execute({ agentName: '', task: 'do something' }, 'call_4')

      assert.strictEqual(result.toolCallId, 'call_4')
      assert.ok(result.output.startsWith('Error:'))
    })

    it('returns error when agentName is missing', async () => {
      const result = await tool.execute({ task: 'do something' }, 'call_5')

      assert.strictEqual(result.toolCallId, 'call_5')
      assert.ok(result.output.startsWith('Error:'))
    })

    it('returns error when task is empty', async () => {
      const result = await tool.execute({ agentName: 'builder', task: '' }, 'call_6')

      assert.strictEqual(result.toolCallId, 'call_6')
      assert.ok(result.output.startsWith('Error:'))
    })

    it('returns error when target agent does not exist in runtime', async () => {
      mockFactory.createRuntime = () => {
        const rt = stubRuntime()
        rt.start = () => {
          throw new Error("Agent 'ghost' not found")
        }
        return rt
      }
      tool = new DelegateAgentTool(mockFactory)

      const result = await tool.execute({ agentName: 'ghost', task: 'do something' }, 'call_7')

      assert.strictEqual(result.toolCallId, 'call_7')
      assert.ok(result.output.startsWith('Error:'))
      assert.ok(result.output.includes('ghost'))
    })
  })

  describe('delegation permissions', () => {
    it('rejects delegation to a non-allowed target', async () => {
      tool = new DelegateAgentTool(mockFactory, [AgentName.BUILDER])

      const result = await tool.execute(
        { agentName: AgentName.PLANNER, task: 'do something' },
        'call_perm_1',
      )

      assert.strictEqual(result.toolCallId, 'call_perm_1')
      assert.ok(result.output.startsWith('Error:'))
      assert.ok(result.output.includes('not in the allowed delegation targets'))
    })

    it('allows delegation to an allowed target', async () => {
      tool = new DelegateAgentTool(mockFactory, [AgentName.BUILDER, AgentName.PLANNER])

      const result = await tool.execute(
        { agentName: AgentName.BUILDER, task: 'build something' },
        'call_perm_2',
      )

      assert.strictEqual(result.toolCallId, 'call_perm_2')
      assert.strictEqual(result.output, 'delegated task result')
    })

    it('rejects delegation when allowedTargets is non-empty and target is missing', async () => {
      tool = new DelegateAgentTool(mockFactory, [AgentName.REVIEWER])

      const result = await tool.execute(
        { agentName: AgentName.PLANNER, task: 'plan something' },
        'call_perm_3',
      )

      assert.ok(result.output.startsWith('Error:'))
    })
  })
})

describe('DelegateAgentTool — agent wiring guard', () => {
  it('is NOT registered for explorer, builder, planner, reviewer, or general agents', () => {
    // Build identity tools stubs that the AgentsWire needs
    const identityToolStub: Tool = {
      name: ToolName.ASSUME_IDENTITY,
      description: ToolDescription.ASSUME_IDENTITY,
      parameters: { properties: {} },
      async execute(_args: Record<string, unknown>, toolCallId: string) {
        return { toolCallId, output: '' }
      },
    }
    const loadIdentitySectionStub: Tool = {
      name: ToolName.LOAD_IDENTITY_SECTION,
      description: ToolDescription.LOAD_IDENTITY_SECTION,
      parameters: { properties: {} },
      async execute(_args: Record<string, unknown>, toolCallId: string) {
        return { toolCallId, output: '' }
      },
    }

    // Use ToolsWire for base tools, then add identity stubs
    const tools = new ToolsWire([identityToolStub, loadIdentitySectionStub]).initialize()
    const agents = new AgentsWire(tools).initialize()

    for (const agent of agents) {
      const toolNames = agent.tools.map((t) => t.name)
      assert.ok(
        !toolNames.includes(ToolName.DELEGATE_AGENT),
        `Agent '${agent.name}' should NOT have delegate_agent tool`,
      )
    }
  })
})
