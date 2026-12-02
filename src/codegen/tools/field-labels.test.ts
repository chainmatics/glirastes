import { afterEach, describe, expect, it } from 'vitest';
import { createAppFixture, removeAppFixtures } from './__tests__/app-fixture.js';
import { DEFAULT_GENERATED_MODULE, TOOLS_PATHS } from './config.js';
import { runToolsPipeline } from './pipeline.js';
import { buildDescribeWorklist } from './worklist.js';

afterEach(removeAppFixtures);

const operation = (extra: Record<string, unknown>) => ({
  security: [{ session: [] }],
  responses: { '200': { description: 'ok', content: { 'application/json': { schema: { type: 'object' } } } } },
  ...extra,
});
const users = {
  type: 'object',
  properties: { users: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } } } },
};
const openapi = JSON.stringify({
  openapi: '3.1.0',
  info: { title: 'Users', version: '1' },
  paths: {
    '/api/users': {
      get: operation({
        parameters: [{ name: 'search', in: 'query', required: false, schema: { type: 'string' } }],
        responses: { '200': { description: 'ok', content: { 'application/json': { schema: users } } } },
      }),
    },
    '/api/users/{id}/role': {
      patch: operation({
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object', required: ['role'], additionalProperties: false,
                properties: { role: { type: 'string', enum: ['mitarbeiter', 'teamleiter', 'admin'] } },
              },
            },
          },
        },
      }),
    },
  },
  components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 's' } } },
});

const chatOf = (module: string) => JSON.parse(/export const chatInteractions = (\{[\s\S]*?\n\}) as const;/.exec(module)![1]!) as {
  entities: Array<{ type: string; actions?: Array<{ id: string; args?: unknown[] }> }>;
};
const describeOptions = (root: string) => ({ root, locale: 'de-DE', languages: ['de', 'en'] });

describe('field and option labels from tool-semantics.json', () => {
  it('asks for them in the describe work list and carries them into the chat form arguments', async () => {
    const fixture = await createAppFixture({ 'api/openapi.json': openapi }, {
      toolsConfig: { locale: 'de-DE', sources: [{ kind: 'openapi', document: 'api/openapi.json' }] },
    });
    await runToolsPipeline({ root: fixture.root, mode: 'write' });
    const roleAction = () => fixture.read(DEFAULT_GENERATED_MODULE)
      .then((module) => chatOf(module).entities[0]!.actions!.find((action) => action.id === 'user.usersRole.update')!);
    expect((await roleAction()).args).toEqual([
      { name: 'role', label: 'Role', required: true, options: ['mitarbeiter', 'teamleiter', 'admin'] },
    ]);

    const before = buildDescribeWorklist(await runToolsPipeline({ root: fixture.root, mode: 'frozen', keepGoing: true }), describeOptions(fixture.root));
    const item = before.items.find((entry) => entry.stableKey === 'PATCH /api/users/:id/role')!;
    expect(item.gaps).toContain('field-labels-missing');
    expect(item.targets.semantics.expected).toMatchObject({
      fields: {
        role: {
          label: { de: expect.any(String), en: expect.any(String) },
          options: { mitarbeiter: { de: expect.any(String), en: expect.any(String) }, admin: { de: expect.any(String), en: expect.any(String) } },
        },
      },
      origin: { fields: 'agent' },
    });
    const search = before.items.find((entry) => entry.stableKey === 'GET /api/users');
    expect(search?.gaps ?? []).not.toContain('field-labels-missing');
    expect(search?.targets.semantics.expected ?? {}).not.toHaveProperty('fields');

    await fixture.write(TOOLS_PATHS.semantics, `${JSON.stringify({
      schemaVersion: 1,
      tools: [{
        stableKey: 'PATCH /api/users/:id/role',
        fields: {
          role: {
            label: { de: 'Rolle', en: 'Role' },
            options: {
              mitarbeiter: { de: 'Mitarbeiter', en: 'Member' },
              teamleiter: { de: 'Teamleiter', en: 'Team lead' },
              admin: { de: 'Administrator', en: 'Administrator' },
            },
          },
        },
      }],
    }, null, 2)}\n`);
    await runToolsPipeline({ root: fixture.root, mode: 'write' });
    expect((await roleAction()).args).toEqual([{
      name: 'role',
      label: { de: 'Rolle', en: 'Role' },
      required: true,
      options: ['mitarbeiter', 'teamleiter', 'admin'],
      optionLabels: {
        mitarbeiter: { de: 'Mitarbeiter', en: 'Member' },
        teamleiter: { de: 'Teamleiter', en: 'Team lead' },
        admin: { de: 'Administrator', en: 'Administrator' },
      },
    }]);
    const contracts = JSON.parse(await fixture.read(TOOLS_PATHS.contracts)) as { tools: Array<{ stableKey: string; fieldLabels?: unknown }> };
    expect(contracts.tools.find((tool) => tool.stableKey === 'PATCH /api/users/:id/role')?.fieldLabels).toMatchObject({ role: { label: { de: 'Rolle' } } });
    const frozen = await runToolsPipeline({ root: fixture.root, mode: 'frozen', keepGoing: true });
    expect(frozen.driftPaths).toEqual([]);
    expect((await runToolsPipeline({ root: fixture.root, mode: 'integrity' })).driftPaths).toEqual([]);
    const after = buildDescribeWorklist(frozen, describeOptions(fixture.root));
    expect(after.items.find((entry) => entry.stableKey === 'PATCH /api/users/:id/role')?.gaps ?? []).not.toContain('field-labels-missing');
  }, 180_000);

  it('rejects an entry whose fields do not match the schema and keeps the derived labels', async () => {
    const fixture = await createAppFixture({ 'api/openapi.json': openapi }, {
      toolsConfig: { locale: 'de-DE', sources: [{ kind: 'openapi', document: 'api/openapi.json' }] },
    });
    await fixture.write(TOOLS_PATHS.semantics, `${JSON.stringify({
      schemaVersion: 1,
      tools: [{ stableKey: 'PATCH /api/users/:id/role', fields: { role: { label: { de: 'Rolle' }, hint: 'x' } } }],
    })}\n`);
    const result = await runToolsPipeline({ root: fixture.root, mode: 'write', keepGoing: true });
    expect(result.findings.map((finding) => finding.code)).toContain('tool-semantics-invalid');
    const module = await fixture.read(DEFAULT_GENERATED_MODULE);
    const action = chatOf(module).entities[0]!.actions!.find((entry) => entry.id === 'user.usersRole.update')!;
    expect(action.args).toEqual([{ name: 'role', label: 'Role', required: true, options: ['mitarbeiter', 'teamleiter', 'admin'] }]);
  }, 180_000);
});
