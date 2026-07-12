export interface LoggerConsoleConfig {
  silent?: boolean
}

export interface LoggerJsonlConfig {
  silent?: boolean
}

export interface LoggerConfig {
  console?: LoggerConsoleConfig
  jsonl?: LoggerJsonlConfig
}

export interface Config {
  defaultModelId: string
  maxIterations: number
  sessionsDir: string
  openaiApiKey: string
  openaiBaseUrl: string
  identitiesDir: string
  logger?: LoggerConfig
}

export interface ConfigService {
  get<T extends keyof Config>(key: T): Config[T]
}
