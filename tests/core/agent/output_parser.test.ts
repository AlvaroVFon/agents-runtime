import { describe, it } from 'node:test'
import assert from 'node:assert'
import { OutputKind } from '@core/agent/agent_types.js'
import type { PlanOutput, ReviewOutput, GeneralOutput } from '@core/agent/agent_output_types.js'
import { OutputParser } from '@core/agent/output_parser.js'
import { OutputStrategiesRegistry } from '@core/agent/output_strategies_registry.js'
import { SystemPromptBuilder } from '@core/agent/system_prompt.builder.js'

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
              agent: 'general',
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
