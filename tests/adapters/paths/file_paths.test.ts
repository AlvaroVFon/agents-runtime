import { describe, it, before, after } from 'node:test'
import assert from 'node:assert'
import { join, resolve } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { FilePaths } from '@adapters/paths/file_paths.js'

const REPO_ROOT = resolve(import.meta.dirname, '..', '..', '..')

function makeRuntimeHomeFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'file_paths_test_'))
  const pkg = { name: 'agent-runtime', version: '0.0.0-test' }
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg))
  mkdirSync(join(dir, 'identities'), { recursive: true })
  return dir
}

describe('FilePaths adapter', () => {
  const originalEnv = { ...process.env }

  before(() => {
    delete process.env.AGENT_RUNTIME_HOME
    delete process.env.AGENT_RUNTIME_CONFIG
    delete process.env.AGENT_RUNTIME_SESSIONS_DIR
    delete process.env.AGENT_RUNTIME_LOGS_DIR
    delete process.env.XDG_DATA_HOME
  })

  after(() => {
    process.env = originalEnv
  })

  describe('runtimeHome resolution', () => {
    it('locates the agent-runtime package root from the adapter file location', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.runtimeHome, REPO_ROOT)
    })

    it('honors AGENT_RUNTIME_HOME environment variable', () => {
      const fixture = makeRuntimeHomeFixture()
      try {
        process.env.AGENT_RUNTIME_HOME = fixture
        const paths = new FilePaths()
        assert.strictEqual(paths.runtimeHome, fixture)
      } finally {
        rmSync(fixture, { recursive: true, force: true })
        delete process.env.AGENT_RUNTIME_HOME
      }
    })

    it('honors explicit runtimeHome option over env var', () => {
      const fixture = makeRuntimeHomeFixture()
      const envFixture = makeRuntimeHomeFixture()
      try {
        process.env.AGENT_RUNTIME_HOME = envFixture
        const paths = new FilePaths({ runtimeHome: fixture })
        assert.strictEqual(paths.runtimeHome, fixture)
      } finally {
        rmSync(fixture, { recursive: true, force: true })
        rmSync(envFixture, { recursive: true, force: true })
        delete process.env.AGENT_RUNTIME_HOME
      }
    })
  })

  describe('projectTarget', () => {
    it('returns process.cwd()', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.projectTarget, process.cwd())
    })
  })

  describe('configPath resolution', () => {
    it('defaults to <runtimeHome>/config.json', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.configPath, join(paths.runtimeHome, 'config.json'))
    })

    it('honors AGENT_RUNTIME_CONFIG env var', () => {
      process.env.AGENT_RUNTIME_CONFIG = '/tmp/custom/config.json'
      try {
        const paths = new FilePaths()
        assert.strictEqual(paths.configPath, '/tmp/custom/config.json')
      } finally {
        delete process.env.AGENT_RUNTIME_CONFIG
      }
    })

    it('honors explicit configPath option', () => {
      const paths = new FilePaths({ configPath: '/tmp/explicit/config.json' })
      assert.strictEqual(paths.configPath, '/tmp/explicit/config.json')
    })

    it('explicit option beats env var', () => {
      process.env.AGENT_RUNTIME_CONFIG = '/tmp/from-env.json'
      try {
        const paths = new FilePaths({ configPath: '/tmp/from-option.json' })
        assert.strictEqual(paths.configPath, '/tmp/from-option.json')
      } finally {
        delete process.env.AGENT_RUNTIME_CONFIG
      }
    })
  })

  describe('identitiesDir resolution', () => {
    it('defaults to <runtimeHome>/identities', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.identitiesDir, join(paths.runtimeHome, 'identities'))
    })

    it('honors explicit identitiesDir option', () => {
      const paths = new FilePaths({ identitiesDir: '/tmp/custom-identities' })
      assert.strictEqual(paths.identitiesDir, '/tmp/custom-identities')
    })
  })

  describe('sessionsDir resolution', () => {
    it('defaults to <runtimeHome>/sessions (writable)', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.sessionsDir, join(paths.runtimeHome, 'sessions'))
    })

    it('honors AGENT_RUNTIME_SESSIONS_DIR env var', () => {
      process.env.AGENT_RUNTIME_SESSIONS_DIR = '/tmp/custom-sessions'
      try {
        const paths = new FilePaths()
        assert.strictEqual(paths.sessionsDir, '/tmp/custom-sessions')
      } finally {
        delete process.env.AGENT_RUNTIME_SESSIONS_DIR
      }
    })

    it('honors explicit sessionsDir option', () => {
      const paths = new FilePaths({ sessionsDir: '/tmp/explicit-sessions' })
      assert.strictEqual(paths.sessionsDir, '/tmp/explicit-sessions')
    })
  })

  describe('logsDir resolution', () => {
    it('defaults to <runtimeHome>/logs (writable)', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.logsDir, join(paths.runtimeHome, 'logs'))
    })

    it('honors AGENT_RUNTIME_LOGS_DIR env var', () => {
      process.env.AGENT_RUNTIME_LOGS_DIR = '/tmp/custom-logs'
      try {
        const paths = new FilePaths()
        assert.strictEqual(paths.logsDir, '/tmp/custom-logs')
      } finally {
        delete process.env.AGENT_RUNTIME_LOGS_DIR
      }
    })

    it('honors explicit logsDir option', () => {
      const paths = new FilePaths({ logsDir: '/tmp/explicit-logs' })
      assert.strictEqual(paths.logsDir, '/tmp/explicit-logs')
    })
  })

  describe('envFile', () => {
    it('points to <runtimeHome>/.env', () => {
      const paths = new FilePaths()
      assert.strictEqual(paths.envFile, join(paths.runtimeHome, '.env'))
    })
  })

  describe('immutability', () => {
    it('all paths are readonly strings', () => {
      const paths = new FilePaths()
      assert.strictEqual(typeof paths.runtimeHome, 'string')
      assert.strictEqual(typeof paths.projectTarget, 'string')
      assert.strictEqual(typeof paths.configPath, 'string')
      assert.strictEqual(typeof paths.identitiesDir, 'string')
      assert.strictEqual(typeof paths.sessionsDir, 'string')
      assert.strictEqual(typeof paths.logsDir, 'string')
      assert.strictEqual(typeof paths.envFile, 'string')
    })
  })
})
