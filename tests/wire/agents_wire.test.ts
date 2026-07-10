import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert'

import { AgentsWire } from '@/wire/agents_wire.js'
import { ToolsWire } from '@/wire/tools_wire.js'
import { IdentitiesWire } from '@/wire/identities_wire.js'
import { DefaultConfigService } from '@adapters/config/config_service.js'
import { FilePaths } from '@adapters/paths/file_paths.js'
import { AgentName } from '@core/agent/agent_types.js'
import { ToolName } from '@core/tool/tool_types.js'
import { IdentityContext } from '@core/identities/identity_context.js'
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
  })

  it('registers the four predefined agents (classifier and orchestrator are created at call-time)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    const names = agents.map((a) => a.name).sort()
    // CLASSIFIER and ORCHESTRATOR are NOT pre-registered in AgentsWire
    // They are created dynamically at call-time (route(), future orchestrate())
    const expected = [
      AgentName.BUILDER,
      AgentName.EXPLORER,
      AgentName.PLANNER,
      AgentName.REVIEWER,
    ].sort()
    assert.deepStrictEqual(names, expected)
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
      ToolName.POP_IDENTITY,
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

  it('attaches identity tools to every agent (push_identity + pop_identity + load_identity_section)', () => {
    const identityContext = new IdentityContext()
    const wire = new AgentsWire(tools, '', identityContext)
    const agents = wire.initialize()

    for (const agent of agents) {
      const toolNames = agent.tools.map((t) => t.name)
      assert.ok(
        toolNames.includes(ToolName.PUSH_IDENTITY),
        `agent ${agent.name} should have push_identity`,
      )
      assert.ok(
        toolNames.includes(ToolName.POP_IDENTITY),
        `agent ${agent.name} should have pop_identity`,
      )
      assert.ok(
        toolNames.includes(ToolName.LOAD_IDENTITY_SECTION),
        `agent ${agent.name} should have load_identity_section`,
      )
    }
  })
})
