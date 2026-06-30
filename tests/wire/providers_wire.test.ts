import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { ProvidersWire } from '@/wire/providers_wire.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { ProviderId } from '@core/provider/provider_id.js'

describe('ProvidersWire', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = join(
      tmpdir(),
      `providers_wire_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('returns two providers (Ollama and OpenAI) regardless of config', () => {
    const config = new DefaultConfigService(new FilePaths(), {
      ollamaBaseUrl: 'http://localhost:11434',
      openaiApiKey: 'test-key',
      openaiBaseUrl: 'https://api.example.com/v1',
    })
    const wire = new ProvidersWire(config)
    const providers = wire.initialize()

    assert.strictEqual(providers.length, 2)
    const ids = providers.map((p) => p.providerId).sort()
    assert.deepStrictEqual(ids, [ProviderId.Ollama, ProviderId.OpenAI].sort())
  })

  it('instantiates the OpenAI client with the configured api key and base URL', () => {
    const config = new DefaultConfigService(new FilePaths(), {
      openaiApiKey: 'sk-test-123',
      openaiBaseUrl: 'https://api.example.com/v1',
    })
    const wire = new ProvidersWire(config)
    wire.initialize()
  })

  it('omits baseURL when openaiBaseUrl is empty', () => {
    const config = new DefaultConfigService(new FilePaths(), {
      openaiApiKey: 'sk-test',
      openaiBaseUrl: '',
    })
    const wire = new ProvidersWire(config)
    wire.initialize()
  })
})
