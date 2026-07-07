import type { Agent } from '@core/agent/agent_interface.js'
import { OutputKind } from '@core/agent/agent_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import type { Context } from '@core/context/context.js'
import type { EventBus } from '@core/events/event_bus_interface.js'
import type { History } from '@core/history/history_interface.js'
import type { Message } from '@core/types/message_types.js'
import type { Model } from '@core/model/model_interface.js'
import type { ModelResponse } from '@core/model/types.js'
import type { Provider } from '@core/provider/provider_interface.js'
import { HealthStatus } from '@core/provider/types.js'
import { FinishReason } from '@core/model/types.js'
import type { Tool } from '@core/tool/tool_interface.js'
import type { ToolResult } from '@core/tool/types.js'

export function makeModel(
  chat: (messages: Message[]) => Promise<ModelResponse>,
  modelId = 'm',
): Model {
  return {
    modelId,
    providerId: 'p',
    capabilities: { toolCalling: true, streaming: true, maxTokens: 4096, contextWindow: 8192 },
    tools: [],
    chat: chat as Model['chat'],
    chatStream: async function* () {},
    countTokens: async () => 0,
    getInfo: () => ({
      modelId,
      providerId: 'p',
      capabilities: { toolCalling: true, streaming: true, maxTokens: 4096, contextWindow: 8192 },
    }),
  }
}

export function makeProvider(model: Model, providerId = 'p'): Provider {
  return {
    providerId,
    getModel: async () => model,
    listModels: async () => [],
    health: async () => ({ status: HealthStatus.OK }),
  }
}

const mockOutputParser = new OutputParser(new OutputStrategiesRegistry())

export function makeAgent(
  executeOrFn: (messages: Message[], model: Model) => Promise<ModelResponse>,
  options: {
    name?: string
    tools?: Tool[]
    system?: string
    description?: string
    outputKind?: OutputKind
  } = {},
): Agent {
  const outputKind = options.outputKind ?? OutputKind.GENERAL

  const execute: Agent['execute'] = async (messages, model) => {
    const response = await executeOrFn(messages, model)

    if (response.toolCalls?.length) {
      return { kind: 'tool_calls', toolCalls: response.toolCalls, response }
    }

    const parseResult = mockOutputParser.parse(response.content, outputKind)
    if (parseResult.success) {
      return { kind: 'output', output: parseResult.data, response }
    }

    return { kind: 'parse_error', feedback: parseResult.feedback, response }
  }

  return {
    name: options.name ?? 'a',
    system: options.system ?? '',
    description: options.description ?? '',
    tools: options.tools ?? [],
    outputKind,
    execute,
  }
}

export function makeContext(history: History, eventBus: EventBus): Context {
  return {
    history,
    contextManager: {
      trim: () => ({ messages: history.messages.slice() as Message[], tokens: [] }),
    },
    getWindow: () => ({ messages: history.messages.slice() as Message[], tokens: [] }),
    addAndWindow: (msg: Message, tokens: number) => {
      history.add(msg, tokens)
      return { messages: history.messages.slice() as Message[], tokens: [] }
    },
    eventBus,
  } as unknown as Context
}

export function makeEventBus(capture?: {
  onEmit?: (type: string, payload: unknown) => void
}): EventBus {
  return {
    emit: (type, payload) => {
      capture?.onEmit?.(type, payload)
    },
    on: () => ({ [Symbol.dispose]: () => {} }),
    once: () => ({ [Symbol.dispose]: () => {} }),
    off: () => {},
    removeAllListeners: () => {},
    getStore: () => undefined,
  }
}

export function stubResponse(overrides: Partial<ModelResponse> = {}): ModelResponse {
  return {
    content: '',
    usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    finishReason: FinishReason.STOP,
    modelId: 'm',
    ...overrides,
  }
}

export function makeTool(
  name: string,
  executeFn?: (
    args: Record<string, unknown>,
    id: string,
    signal?: AbortSignal,
  ) => Promise<ToolResult>,
): Tool {
  return {
    name,
    description: `tool ${name}`,
    parameters: { properties: {} },
    execute: executeFn ?? (async (_args, id) => ({ toolCallId: id, output: `${name} executed` })),
  }
}
