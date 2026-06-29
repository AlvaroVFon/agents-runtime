import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Config, ConfigService } from '@/core/config/config.interface.js'

const CONFIG_FILE = 'config.json'

function defaults(): Config {
  return {
    defaultModelId: 'deepseek-v4-flash',
    maxIterations: 150,
    sessionsDir: 'sessions',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiBaseUrl: process.env.OPENAI_BASE_URL || '',
    ollamaBaseUrl: process.env.OLLAMA_HOST || 'http://127.0.0.1:11434',
    bashDefaultTimeout: 30_000,
    bashMaxTimeout: 300_000,
    bashMaxBuffer: 1_048_576,
    eventStoreMax: 1_000,
    eventBusMaxListeners: 100,
    historyPath: 'logs/history.jsonl',
    identitiesDir: 'identities',
  }
}

export class DefaultConfigService implements ConfigService {
  private config: Config

  constructor(overrides?: Partial<Config>, configPath?: string) {
    this.config = this.resolve(overrides, configPath)
  }

  configure(overrides?: Partial<Config>, configPath?: string): void {
    this.config = this.resolve(overrides, configPath)
  }

  get<T extends keyof Config>(key: T): Config[T] {
    return this.config[key]
  }

  getAll(): Config {
    return { ...this.config }
  }

  private resolve(overrides?: Partial<Config>, configPath?: string): Config {
    const path = configPath ?? resolve(CONFIG_FILE)
    const fromFile = loadFile(path)
    const fromEnv = loadEnv()
    return { ...defaults(), ...fromFile, ...fromEnv, ...overrides }
  }
}

function loadFile(path: string): Partial<Config> {
  try {
    const data = readFileSync(path, 'utf-8')
    return JSON.parse(data) as Partial<Config>
  } catch {
    return {}
  }
}

function loadEnv(): Partial<Config> {
  const config: Partial<Config> = {}

  if (process.env.OPENAI_API_KEY) {
    config.openaiApiKey = process.env.OPENAI_API_KEY
  }
  if (process.env.OPENAI_BASE_URL) {
    config.openaiBaseUrl = process.env.OPENAI_BASE_URL
  }
  if (process.env.OLLAMA_HOST) {
    config.ollamaBaseUrl = process.env.OLLAMA_HOST
  }
  if (process.env.DEFAULT_MODEL_ID) {
    config.defaultModelId = process.env.DEFAULT_MODEL_ID
  }
  if (process.env.MAX_ITERATIONS) {
    config.maxIterations = Number(process.env.MAX_ITERATIONS)
  }
  if (process.env.SESSIONS_DIR) {
    config.sessionsDir = process.env.SESSIONS_DIR
  }
  if (process.env.HISTORY_PATH) {
    config.historyPath = process.env.HISTORY_PATH
  }
  if (process.env.IDENTITIES_DIR) {
    config.identitiesDir = process.env.IDENTITIES_DIR
  }

  return config
}

export const config = new DefaultConfigService()
