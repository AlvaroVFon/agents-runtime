import type { ToolCall } from '@/core/tool/types.js'

export enum Role {
  SYSTEM = 'system',
  USER = 'user',
  ASSISTANT = 'assistant',
  TOOL = 'tool',
}

export type Message =
  | { role: Role.SYSTEM; content: string }
  | { role: Role.USER; content: string }
  | { role: Role.ASSISTANT; content: string; toolCalls?: ToolCall[] }
  | { role: Role.TOOL; toolCallId: string; content: string }
