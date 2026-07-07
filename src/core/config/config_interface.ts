export interface Config {
  defaultModelId: string
  maxIterations: number
  sessionsDir: string
  openaiApiKey: string
  openaiBaseUrl: string
  identitiesDir: string
}

export interface ConfigService {
  get<T extends keyof Config>(key: T): Config[T]
}
