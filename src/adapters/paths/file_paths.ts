import { resolve, dirname, join } from 'node:path'
import { existsSync, accessSync, constants, readFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import type { RuntimePaths } from '@core/paths/runtime_paths_interface.js'

const PACKAGE_NAME = 'agent-runtime'
const XDG_DATA_HOME = process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share')
const FALLBACK_DATA_DIR = join(XDG_DATA_HOME, 'agent-runtime')
const MAX_FINDUP_DEPTH = 50

export interface FilePathsOptions {
  runtimeHome?: string
  configPath?: string
  identitiesDir?: string
  sessionsDir?: string
  logsDir?: string
}

export class FilePaths implements RuntimePaths {
  private readonly runtimeHome_: string
  private readonly configPathOverride_: string | undefined
  private readonly identitiesOverride_: string | undefined
  private readonly sessionsOverride_: string | undefined
  private readonly logsOverride_: string | undefined

  constructor(options: FilePathsOptions = {}) {
    this.runtimeHome_ = options.runtimeHome ?? resolveRuntimeHome()
    this.configPathOverride_ = options.configPath
    this.identitiesOverride_ = options.identitiesDir
    this.sessionsOverride_ = options.sessionsDir
    this.logsOverride_ = options.logsDir
  }

  get runtimeHome(): string {
    return this.runtimeHome_
  }

  get projectTarget(): string {
    return process.cwd()
  }

  get configPath(): string {
    return (
      this.configPathOverride_ ??
      process.env.AGENT_RUNTIME_CONFIG ??
      join(this.runtimeHome_, 'config.json')
    )
  }

  get identitiesDir(): string {
    return this.identitiesOverride_ ?? join(this.runtimeHome_, 'identities')
  }

  get sessionsDir(): string {
    return (
      this.sessionsOverride_ ??
      process.env.AGENT_RUNTIME_SESSIONS_DIR ??
      this.writableDir(join(this.runtimeHome_, 'sessions'))
    )
  }

  get logsDir(): string {
    return (
      this.logsOverride_ ??
      process.env.AGENT_RUNTIME_LOGS_DIR ??
      this.writableDir(join(this.runtimeHome_, 'logs'))
    )
  }

  get envFile(): string {
    return join(this.runtimeHome_, '.env')
  }

  private writableDir(preferred: string): string {
    if (ensureWritable(preferred)) return preferred
    return join(FALLBACK_DATA_DIR, basename(preferred))
  }
}

function resolveRuntimeHome(): string {
  const env = process.env.AGENT_RUNTIME_HOME
  if (env) return resolve(env)
  const start = import.meta.dirname
  const found = findPackageRoot(start, PACKAGE_NAME)
  if (!found) {
    throw new Error(
      `Could not locate agent-runtime package root from ${start}. ` +
        `Set AGENT_RUNTIME_HOME environment variable to the package directory.`,
    )
  }
  return found
}

function findPackageRoot(start: string, name: string): string | null {
  let dir = start
  for (let i = 0; i < MAX_FINDUP_DEPTH; i++) {
    const candidate = join(dir, 'package.json')
    if (existsSync(candidate)) {
      try {
        const pkg = JSON.parse(readFileSync(candidate, 'utf-8')) as { name?: string }
        if (pkg && pkg.name === name) return dir
      } catch {}
    }
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

function ensureWritable(dir: string): boolean {
  try {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    accessSync(dir, constants.W_OK)
    return true
  } catch {
    return false
  }
}

function basename(p: string): string {
  return p.split(/[\\/]/).pop() ?? p
}
