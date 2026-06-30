export enum EventType {
  MODEL_REQUEST = 'model:request',
  MODEL_RESPONSE = 'model:response',
  MODEL_ERROR = 'model:error',
  MODEL_STREAM_CHUNK = 'model:stream:chunk',

  TOOL_START = 'tool:start',
  TOOL_COMPLETE = 'tool:complete',
  TOOL_ERROR = 'tool:error',

  AGENT_START = 'agent:start',
  AGENT_STEP = 'agent:step',
  AGENT_COMPLETE = 'agent:complete',
  AGENT_SWITCH = 'agent:switch',
  AGENT_ERROR = 'agent:error',

  WORKFLOW_START = 'workflow:start',
  WORKFLOW_STEP_START = 'workflow:step:start',
  WORKFLOW_STEP_DONE = 'workflow:step:done',
  WORKFLOW_COMPLETE = 'workflow:complete',
  WORKFLOW_ERROR = 'workflow:error',

  RUNTIME_START = 'runtime:start',
  RUNTIME_STOP = 'runtime:stop',
  RUNTIME_STATUS = 'runtime:status',
  RUNTIME_ERROR = 'runtime:error',
  RUNTIME_PAUSE = 'runtime:pause',
  RUNTIME_RESUME = 'runtime:resume',

  CONTEXT_TRIM = 'context:trim',

  STATE_CHANGE = 'state:change',
  STATE_SNAPSHOT = 'state:snapshot',
}

export interface EventMetadata {
  traceId: string
  spanId: string
  parentSpanId?: string
  timestamp: string
  sequence: number
  sessionId?: string
}

export interface Event<T extends EventType = EventType> {
  type: T
  metadata: EventMetadata
  payload?: EventPayloads[T]
}

export interface EventPayloads extends Record<string, unknown> {
  [EventType.MODEL_REQUEST]: { modelId: string }
  [EventType.MODEL_RESPONSE]: {
    modelId: string
    durationMs: number
    usage: { promptTokens: number; completionTokens: number; totalTokens: number }
  }
  [EventType.MODEL_ERROR]: { modelId: string; error: Error }
  [EventType.MODEL_STREAM_CHUNK]: { modelId: string; chunk: string }
  [EventType.TOOL_START]: { toolName: string; args: Record<string, unknown> }
  [EventType.TOOL_COMPLETE]: { toolName: string; durationMs: number }
  [EventType.TOOL_ERROR]: { toolName: string; error: Error }
  [EventType.AGENT_START]: { sessionId: string; agentName: string; task: string }
  [EventType.AGENT_STEP]: { step: number; action: string; agentName: string }
  [EventType.AGENT_COMPLETE]: {
    sessionId: string
    agentName: string
    totalSteps: number
    stopReason: string
  }
  [EventType.AGENT_SWITCH]: { sessionId: string; from: string; to: string; task: string }
  [EventType.AGENT_ERROR]: { sessionId: string; error: Error }
  [EventType.WORKFLOW_START]: { workflowId: string }
  [EventType.WORKFLOW_STEP_START]: { workflowId: string; step: string }
  [EventType.WORKFLOW_STEP_DONE]: { workflowId: string; step: string; result: string }
  [EventType.WORKFLOW_COMPLETE]: { workflowId: string; totalSteps: number }
  [EventType.WORKFLOW_ERROR]: { workflowId: string; error: Error }
  [EventType.RUNTIME_START]: { agentName: string }
  [EventType.RUNTIME_STOP]: Record<string, never>
  [EventType.RUNTIME_STATUS]: { status: string }
  [EventType.RUNTIME_ERROR]: { error: Error }
  [EventType.RUNTIME_PAUSE]: Record<string, never>
  [EventType.RUNTIME_RESUME]: Record<string, never>
  [EventType.CONTEXT_TRIM]: { beforeTokens: number; afterTokens: number }
  [EventType.STATE_CHANGE]: { key: string; previous: unknown; next: unknown }
  [EventType.STATE_SNAPSHOT]: { snapshot: unknown }
}

export type EventHandler<E extends Event = Event> = (event: E) => void | Promise<void>
