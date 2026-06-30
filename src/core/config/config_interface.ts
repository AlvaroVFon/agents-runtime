export interface Config {
  defaultModelId: string
  maxIterations: number
  sessionsDir: string
  openaiApiKey: string
  openaiBaseUrl: string
  ollamaBaseUrl: string
  bashDefaultTimeout: number
  bashMaxTimeout: number
  bashMaxBuffer: number
  historyPath: string
  eventStoreMax: number
  eventBusMaxListeners: number
  identitiesDir: string
  logsDir: string
}

export interface ConfigService {
  get<T extends keyof Config>(key: T): Config[T]
  getAll(): Config
}
