export interface ProviderHealth {
  status: 'ok' | 'degraded' | 'down'
  message?: string
}

export interface ProviderConfig {
  baseUrl: string
  timeout?: number
  headers?: Record<string, string>
}
