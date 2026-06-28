import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Config, ConfigService } from '@/core/config/config.interface.js'

const CONFIG_FILE = 'config.json'

function defaults(): Config {
  return {
    defaultModelId: 'deepseek-v4-flash',
    maxIterations: 15,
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
  }
}

export class DefaultConfigService implements ConfigService {
  private readonly config: Config

  constructor(overrides?: Partial<Config>, configPath?: string) {
    const path = configPath ?? resolve(CONFIG_FILE)
    const fromFile = loadFile(path)
    const fromEnv = loadEnv()
    this.config = { ...defaults(), ...fromFile, ...fromEnv, ...overrides }
  }

  get<T extends keyof Config>(key: T): Config[T] {
    return this.config[key]
  }

  getAll(): Config {
    return { ...this.config }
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

  return config
}
