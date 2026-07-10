import { describe, it, before, after } from 'node:test'
import assert from 'node:assert'
import { mkdir, rm, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Wire } from '@/wire/wire.js'
import { EventType } from '@core/events/types.js'
import { PlanBuildReviewLoop } from '@core/loop/plan_build_review_loop.js'

const ENABLED = process.env['E2E_REAL_OLLAMA'] === '1'
const OLLAMA_MODEL = process.env['E2E_OLLAMA_MODEL']

const TASK = 'Reply with the single word: pong. Do not call any tools.'

describe('Real Ollama E2E smoke test (opt-in)', () => {
  let rootDir: string

  before(async () => {
    if (!ENABLED) return
    if (!OLLAMA_MODEL) {
      throw new Error('E2E_REAL_OLLAMA=1 requires E2E_OLLAMA_MODEL=<model> (e.g. qwen2.5:3b)')
    }
    rootDir = join(
      tmpdir(),
      `real_ollama_test_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(rootDir, { recursive: true })
    process.env['AGENT_RUNTIME_HOME'] = rootDir
    process.env['AGENT_MODEL'] = OLLAMA_MODEL
  })

  after(async () => {
    if (!ENABLED) return
    await rm(rootDir, { recursive: true, force: true })
  })

  it(
    'runs the plan→build→review pipeline against a local Ollama instance',
    { skip: !ENABLED },
    async () => {
      const wire = new Wire()
      const runtime = wire.createRuntime()
      const sessionId = wire.sessionId

      const loop = new PlanBuildReviewLoop(runtime, wire.eventBus, 3)
      const result = await loop.execute('planner', TASK, OLLAMA_MODEL)

      const eventsPath = join(rootDir, 'sessions', `events`, `${sessionId}.jsonl`)
      const eventsContent = await readFile(eventsPath, 'utf-8')
      const events = eventsContent
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { type: string })
      const types = events.map((e) => e.type)

      const required = [
        EventType.RUNTIME_START,
        EventType.AGENT_START,
        EventType.WORKFLOW_START,
        EventType.WORKFLOW_STEP_START,
        EventType.WORKFLOW_STEP_DONE,
        EventType.WORKFLOW_COMPLETE,
        EventType.AGENT_COMPLETE,
        EventType.RUNTIME_STOP,
      ]
      for (const t of required) {
        assert.ok(types.includes(t), `Expected ${t} in event timeline. Got: ${types.join(', ')}`)
      }

      assert.ok(types.includes(EventType.AGENT_SWITCH), 'Expected at least one AGENT_SWITCH event')

      const workflowStarts = types.filter((t) => t === EventType.WORKFLOW_START).length
      assert.strictEqual(
        workflowStarts,
        1,
        `Expected exactly one WORKFLOW_START, got ${workflowStarts}`,
      )

      const workflowCompletes = types.filter((t) => t === EventType.WORKFLOW_COMPLETE).length
      assert.strictEqual(
        workflowCompletes,
        1,
        `Expected exactly one WORKFLOW_COMPLETE, got ${workflowCompletes}`,
      )

      assert.ok(
        ['completed', 'max_iterations'].includes(result.stopReason),
        `Unexpected stopReason: ${result.stopReason}`,
      )
    },
  )
})
