export enum HealthStatus {
  OK = 'ok',
  DEGRADED = 'degraded',
  DOWN = 'down',
}

export interface ProviderHealth {
  status: HealthStatus
  message?: string
}

export interface ProviderConfig {
  baseUrl: string
  timeout?: number
  headers?: Record<string, string>
}
