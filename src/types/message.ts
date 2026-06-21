import type { ToolCall } from '@/core/tool/types.js'

export type Role = 'system' | 'user' | 'assistant' | 'tool'

export type Content = string

export type Message =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string }
