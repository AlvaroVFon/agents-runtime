import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

import { AgentsWire } from '@/wire/agents_wire.js'
import { ToolsWire } from '@/wire/tools_wire.js'
import { IdentitiesWire } from '@/wire/identities_wire.js'
import { DelegateAgentTool } from '@core/tool/delegate_agent_tool.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { AgentName } from '@core/agent/agent_types.js'
import { ToolName } from '@core/tool/tool_types.js'
import { IdentityContext } from '@core/identities/identity_context.js'
import type { RuntimeFactory } from '@core/tool/runtime_factory_interface.js'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdir } from 'node:fs/promises'

describe('AgentsWire (composition root path)', () => {
  let tools: ReturnType<ToolsWire['initialize']>

  beforeEach(async () => {
    const identitiesDir = join(
      tmpdir(),
      `agents_wire_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    )
    await mkdir(identitiesDir, { recursive: true })
    const paths = new FilePaths({ identitiesDir })
    const config = new DefaultConfigService(paths)
    const { tools: identityTools } = new IdentitiesWire(config, paths).initialize()
    tools = new ToolsWire(identityTools).initialize()

    const mockFactory: RuntimeFactory = {
      createRuntime: () => {
        throw new Error('not used in this test')
      },
    }
    tools.register(
      new DelegateAgentTool(mockFactory, [
        AgentName.CLASSIFIER,
        AgentName.ORCHESTRATOR,
        AgentName.PLANNER,
        AgentName.BUILDER,
        AgentName.EXPLORER,
        AgentName.REVIEWER,
      ]),
    )
  })

  it('registers all six agents', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    const names = agents.map((a) => a.name).sort()
    assert.deepStrictEqual(names, [
      AgentName.BUILDER,
      AgentName.CLASSIFIER,
      AgentName.EXPLORER,
      AgentName.ORCHESTRATOR,
      AgentName.PLANNER,
      AgentName.REVIEWER,
    ])
  })

  it('appends the identity catalog to each agent system prompt when provided', () => {
    const catalog = '\n\n[CATALOG-MARKER] You have identities.'
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, catalog, identityContext)
    const agents = wire.initialize()

    for (const agent of agents) {
      assert.ok(
        agent.system.includes('[CATALOG-MARKER]'),
        `agent ${agent.name} should contain the catalog marker`,
      )
    }
  })

  it('gives the builder agent full access (read, write, list, grep, bash)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()
    const builder = agents.find((a) => a.name === AgentName.BUILDER)
    assert.ok(builder, 'builder agent must exist')

    const toolNames = builder.tools.map((t) => t.name).sort()
    assert.deepStrictEqual(toolNames, [
      ToolName.BASH,
      ToolName.GREP,
      ToolName.LIST_DIR,
      ToolName.LOAD_IDENTITY_SECTION,
      ToolName.PUSH_IDENTITY,
      ToolName.READ_FILE,
      ToolName.WRITE_FILE,
    ])
  })

  it('scopes the reviewer agent to read-only tools (no write/bash)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()
    const reviewer = agents.find((a) => a.name === AgentName.REVIEWER)
    assert.ok(reviewer, 'reviewer agent must exist')

    const toolNames = reviewer.tools.map((t) => t.name).sort()
    assert.deepStrictEqual(toolNames, [
      ToolName.GREP,
      ToolName.LIST_DIR,
      ToolName.LOAD_IDENTITY_SECTION,
      ToolName.POP_IDENTITY,
      ToolName.PUSH_IDENTITY,
      ToolName.READ_FILE,
    ])
  })

  it('gives classifier and orchestrator the delegate_agent tool', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    for (const name of [AgentName.CLASSIFIER, AgentName.ORCHESTRATOR]) {
      const agent = agents.find((a) => a.name === name)
      assert.ok(agent, `${name} agent must exist`)
      assert.ok(
        agent.tools.some((t) => t.name === ToolName.DELEGATE_AGENT),
        `${name} should have delegate_agent`,
      )
    }
  })

  it('excludes delegate_agent from worker agents (planner, builder, explorer, reviewer)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    for (const name of [
      AgentName.PLANNER,
      AgentName.BUILDER,
      AgentName.EXPLORER,
      AgentName.REVIEWER,
    ]) {
      const agent = agents.find((a) => a.name === name)
      assert.ok(agent, `${name} agent must exist`)
      assert.ok(
        !agent.tools.some((t) => t.name === ToolName.DELEGATE_AGENT),
        `${name} should NOT have delegate_agent`,
      )
    }
  })

  it('gives classifier and orchestrator the delegate_agent tool', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    for (const name of [AgentName.CLASSIFIER, AgentName.ORCHESTRATOR]) {
      const agent = agents.find((a) => a.name === name)
      assert.ok(agent, `${name} agent must exist`)
      assert.ok(
        agent.tools.some((t) => t.name === ToolName.DELEGATE_AGENT),
        `${name} should have delegate_agent`,
      )
    }
  })

  it('excludes delegate_agent from worker agents (planner, builder, explorer, reviewer)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    for (const name of [
      AgentName.PLANNER,
      AgentName.BUILDER,
      AgentName.EXPLORER,
      AgentName.REVIEWER,
    ]) {
      const agent = agents.find((a) => a.name === name)
      assert.ok(agent, `${name} agent must exist`)
      assert.ok(
        !agent.tools.some((t) => t.name === ToolName.DELEGATE_AGENT),
        `${name} should NOT have delegate_agent`,
      )
    }
  })

  it('attaches identity tools to agents (load_identity_section on all; push/pop per role)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    const identityToolsByAgent: Partial<Record<AgentName, ToolName[]>> = {
      [AgentName.CLASSIFIER]: [
        ToolName.PUSH_IDENTITY,
        ToolName.POP_IDENTITY,
        ToolName.LOAD_IDENTITY_SECTION,
      ],
      [AgentName.ORCHESTRATOR]: [ToolName.POP_IDENTITY, ToolName.LOAD_IDENTITY_SECTION],
      [AgentName.PLANNER]: [
        ToolName.PUSH_IDENTITY,
        ToolName.POP_IDENTITY,
        ToolName.LOAD_IDENTITY_SECTION,
      ],
      [AgentName.BUILDER]: [ToolName.PUSH_IDENTITY, ToolName.LOAD_IDENTITY_SECTION],
      [AgentName.EXPLORER]: [
        ToolName.PUSH_IDENTITY,
        ToolName.POP_IDENTITY,
        ToolName.LOAD_IDENTITY_SECTION,
      ],
      [AgentName.REVIEWER]: [
        ToolName.PUSH_IDENTITY,
        ToolName.POP_IDENTITY,
        ToolName.LOAD_IDENTITY_SECTION,
      ],
    }

    for (const agent of agents) {
      const toolNames = agent.tools.map((t) => t.name)
      const expected = identityToolsByAgent[agent.name as AgentName]
      assert.ok(expected, `agent ${agent.name} should be in the identity tools map`)
      for (const tool of expected) {
        assert.ok(toolNames.includes(tool), `agent ${agent.name} should have ${tool}`)
      }
    }
  })
})
