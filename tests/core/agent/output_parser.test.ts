import { describe, it } from 'node:test'
import assert from 'node:assert'
import { OutputKind } from '@core/agent/agent_types.js'
import type {
  PlanOutput,
  ReviewOutput,
  GeneralOutput,
  RouteOutput,
  OrchestrationOutput,
} from '@core/agent/output/types.js'
import { OutputParser } from '@core/agent/output/parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output/registry.js'
import { SystemPromptBuilder } from '@core/agent/system/builder.js'

const parser = new OutputParser(new OutputStrategiesRegistry())

describe('OutputParser', () => {
  describe('extract and parse raw PLAN output', () => {
    it('parses valid raw JSON for PLAN', () => {
      const raw = JSON.stringify({
        reasoning: 'The code has issues',
        objective: 'Refactor main module',
        steps: [
          {
            id: 's1',
            description: 'Extract logic',
            agent: 'builder',
            expectedOutcome: 'Clean code',
            complexity: 'medium',
          },
        ],
      })
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as PlanOutput
        assert.strictEqual(data.objective, 'Refactor main module')
        assert.strictEqual(data.steps.length, 1)
        assert.strictEqual(data.reasoning, 'The code has issues')
        assert.strictEqual(data.steps[0]?.complexity, 'medium')
      }
    })

    it('parses JSON from a markdown code block', () => {
      const raw = [
        'Here is my plan:',
        '```json',
        JSON.stringify({
          reasoning: 'Analysis complete',
          objective: 'Fix the bug',
          steps: [
            {
              id: 's1',
              description: 'Find root cause',
              agent: 'explorer',
              expectedOutcome: 'Root cause identified',
              complexity: 'medium',
            },
          ],
        }),
        '```',
        '',
      ].join('\n')
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as PlanOutput
        assert.strictEqual(data.objective, 'Fix the bug')
        assert.strictEqual(data.steps[0]?.complexity, 'medium')
      }
    })

    it('parses JSON from a plain code block without json label', () => {
      const raw = [
        '```',
        JSON.stringify({
          reasoning: 'Quick analysis',
          objective: 'Test objective',
          steps: [
            {
              id: 's1',
              description: 'Step 1',
              agent: 'builder',
              expectedOutcome: 'Done',
              complexity: 'low',
            },
          ],
        }),
        '```',
      ].join('\n')
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as PlanOutput
        assert.strictEqual(data.objective, 'Test objective')
        assert.strictEqual(data.steps[0]?.complexity, 'low')
      }
    })
  })

  describe('validation failures for PLAN', () => {
    it('fails when objective is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Some reasoning',
        steps: [],
      })
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, false)
      if (!result.success) {
        assert.ok(result.feedback.length > 0)
      }
    })

    it('fails when reasoning is missing', () => {
      const raw = JSON.stringify({
        objective: 'Do something',
        steps: [
          { id: 's1', description: 'Step', agent: 'b', expectedOutcome: 'Done', complexity: 'low' },
        ],
      })
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, false)
    })

    it('fails when steps array is empty', () => {
      const raw = JSON.stringify({
        reasoning: 'Empty steps',
        objective: 'Test',
        steps: [],
      })
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, false)
    })

    it('fails when steps is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'No steps',
        objective: 'Test',
      })
      const result = parser.parse(raw, OutputKind.PLAN)
      assert.strictEqual(result.success, false)
    })
  })

  describe('REVIEW output', () => {
    it('parses valid REVIEW output', () => {
      const raw = JSON.stringify({
        reasoning: 'The code looks good overall',
        approved: true,
        feedback: 'Minor style issues',
        issues: [{ severity: 'low', description: 'Missing semicolon', suggestion: 'Add it' }],
      })
      const result = parser.parse(raw, OutputKind.REVIEW)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as ReviewOutput
        assert.strictEqual(data.approved, true)
        assert.strictEqual(data.issues.length, 1)
      }
    })

    it('fails when approved is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Review',
        feedback: 'Needs work',
        issues: [],
      })
      const result = parser.parse(raw, OutputKind.REVIEW)
      assert.strictEqual(result.success, false)
    })

    it('fails when issues is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Review',
        approved: true,
        feedback: 'Looks fine',
      })
      const result = parser.parse(raw, OutputKind.REVIEW)
      assert.strictEqual(result.success, false)
    })
  })

  describe('GENERAL output', () => {
    it('parses valid GENERAL output', () => {
      const raw = JSON.stringify({
        reasoning: 'Investigated the issue',
        summary: 'Found the root cause',
        keyFindings: ['Bug in config parser'],
      })
      const result = parser.parse(raw, OutputKind.GENERAL)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as GeneralOutput
        assert.strictEqual(data.summary, 'Found the root cause')
        assert.strictEqual(data.keyFindings?.length, 1)
      }
    })

    it('fails when summary is missing', () => {
      const raw = JSON.stringify({ reasoning: 'No summary' })
      const result = parser.parse(raw, OutputKind.GENERAL)
      assert.strictEqual(result.success, false)
    })
  })

  describe('ROUTE output', () => {
    it('parses valid ROUTE output', () => {
      const raw = JSON.stringify({
        reasoning: 'Security review task',
        category: 'security',
        targetAgent: 'reviewer',
        task: 'Review the auth module',
        result: 'Found 2 vulnerabilities',
      })
      const result = parser.parse(raw, OutputKind.ROUTE)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as RouteOutput
        assert.strictEqual(data.category, 'security')
        assert.strictEqual(data.targetAgent, 'reviewer')
        assert.strictEqual(data.task, 'Review the auth module')
        assert.strictEqual(data.result, 'Found 2 vulnerabilities')
      }
    })

    it('fails when category is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Test',
        targetAgent: 'builder',
        task: 'Build it',
        result: 'Done',
      })
      const result = parser.parse(raw, OutputKind.ROUTE)
      assert.strictEqual(result.success, false)
    })

    it('fails when targetAgent is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Test',
        category: 'feature',
        task: 'Build it',
        result: 'Done',
      })
      const result = parser.parse(raw, OutputKind.ROUTE)
      assert.strictEqual(result.success, false)
    })
  })

  describe('ORCHESTRATION output', () => {
    it('parses valid ORCHESTRATION output', () => {
      const raw = JSON.stringify({
        reasoning: 'Broke down the task',
        objective: 'Build a CLI tool',
        subtaskResults: [
          { agent: 'explorer', task: 'Analyze deps', result: 'Found 3 deps' },
          { agent: 'builder', task: 'Implement CLI', result: 'Done' },
        ],
        finalSummary: 'CLI tool built successfully with all deps',
      })
      const result = parser.parse(raw, OutputKind.ORCHESTRATION)
      assert.strictEqual(result.success, true)
      if (result.success) {
        const data = result.data as OrchestrationOutput
        assert.strictEqual(data.objective, 'Build a CLI tool')
        assert.strictEqual(data.subtaskResults.length, 2)
        assert.strictEqual(data.subtaskResults[0]?.agent, 'explorer')
        assert.strictEqual(data.finalSummary, 'CLI tool built successfully with all deps')
      }
    })

    it('fails when objective is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Test',
        subtaskResults: [{ agent: 'explorer', task: 'Explore', result: 'Found' }],
        finalSummary: 'Done',
      })
      const result = parser.parse(raw, OutputKind.ORCHESTRATION)
      assert.strictEqual(result.success, false)
    })

    it('fails when subtaskResults is empty array', () => {
      const raw = JSON.stringify({
        reasoning: 'Test',
        objective: 'Build',
        subtaskResults: [],
        finalSummary: 'Done',
      })
      const result = parser.parse(raw, OutputKind.ORCHESTRATION)
      assert.strictEqual(result.success, false)
    })

    it('fails when finalSummary is missing', () => {
      const raw = JSON.stringify({
        reasoning: 'Test',
        objective: 'Build',
        subtaskResults: [{ agent: 'explorer', task: 'Explore', result: 'Found' }],
      })
      const result = parser.parse(raw, OutputKind.ORCHESTRATION)
      assert.strictEqual(result.success, false)
    })
  })

  describe('edge cases', () => {
    it('fails on non-JSON text', () => {
      const result = parser.parse('Hello world, I am a response', OutputKind.GENERAL)
      assert.strictEqual(result.success, false)
    })

    it('fails on empty string', () => {
      const result = parser.parse('', OutputKind.GENERAL)
      assert.strictEqual(result.success, false)
    })

    it('fails on JSON array instead of object', () => {
      const result = parser.parse('["a", "b"]', OutputKind.GENERAL)
      assert.strictEqual(result.success, false)
    })

    it('returns useful feedback message on failure', () => {
      const result = parser.parse('not json', OutputKind.GENERAL)
      assert.ok(!result.success)
      if (!result.success) {
        assert.ok(result.feedback.includes('not be parsed as JSON'))
      }
    })
  })

  describe('SystemPromptBuilder', () => {
    it('builds base prompt with injections in order', () => {
      const builder = new SystemPromptBuilder()
      const result = builder
        .add(20, '\n--- section 2 ---')
        .add(10, '\n--- section 1 ---')
        .build('Base prompt')
      assert.strictEqual(result, 'Base prompt\n--- section 1 ---\n--- section 2 ---')
    })

    it('handles empty sections', () => {
      const result = new SystemPromptBuilder().build('Base')
      assert.strictEqual(result, 'Base')
    })

    it('chains add calls', () => {
      const result = new SystemPromptBuilder().add(10, 'a').build('x')
      assert.strictEqual(result, 'xa')
    })

    it('preserves insertion order for same order value', () => {
      const result = new SystemPromptBuilder().add(10, 'first').add(10, 'second').build('')
      assert.strictEqual(result, 'firstsecond')
    })
  })
})
