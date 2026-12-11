import { existsSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { AppSetupArtifactSchema } from '../../contracts/index.js';
import { compareCodeUnits } from './canonical.js';
import { TOOLS_PATHS } from './config.js';
import { ToolContractsFileSchema } from './files.js';
import type { ToolsPipelineResult, ToolsPipelineTool } from './pipeline.js';
import { evaluateRouting, type RoutingSentenceFailure } from './routing-eval.js';
import { SEMANTICS_FIELDS } from './semantics.js';
import type { ToolFinding } from './types.js';

/**
 * Work lists for the developer's own coding agent (spec 4.6 "Local und
 * Free"). The CLI never calls a model: it names what is open, where the
 * evidence is, which file the answer goes to and in which format. The skills
 * `maintaining-glirastes-tools` and `describing-glirastes-tools` explain how
 * to work through them; the next `glirastes tools refresh` checks every
 * answer with the same rules, whoever wrote it.
 */
export const WORKLIST_SCHEMA_VERSION = 1;

/** Placeholder the agent replaces with its model slug or name, e.g. `claude-code`. */
export const MODEL_PLACEHOLDER = '<your model or coding agent, e.g. claude-code>';

export type WorklistTarget =
  /** The agent writes data into a `.glirastes` input file. */
  | { kind: 'file'; file: string; key: string }
  /** The agent changes app code (never a route handler's logic, never generated files). */
  | { kind: 'app-code'; files: string[] }
  /** Only the developer may do this; the agent shows the command and stops. */
  | { kind: 'developer'; command: string }
  /**
   * An entry a person wrote or reviewed (human or locked): the agent leaves
   * it exactly as it is and reports it, with `message`, for human review.
   */
  | { kind: 'review'; file: string; key: string };

export interface WorklistEvidence {
  route: string;
  executionKind: 'endpoint' | 'ui';
  params: ToolsPipelineTool['params'];
  interfaceDigest: string | null;
  riskClass: string;
  requiresApproval: boolean;
  enabled: boolean;
  contractSource: string | null;
  schemaQuality: string;
  descriptionOrigin: string;
}

export interface ResolveWorkItem {
  /** The name `glirastes tools status` prints; the stable key when no tool carries the finding. */
  tool: string;
  stableKey: string;
  toolId: string | null;
  code: string;
  severity: ToolFinding['severity'];
  message: string;
  owner: 'agent' | 'developer';
  files: string[];
  evidence: WorklistEvidence | null;
  target: WorklistTarget;
  expected?: unknown;
  nextAction: string;
}

export interface BlockingFinding {
  code: string;
  subjectRef: string;
  message: string;
  nextAction: string;
}

export interface ResolveWorklist {
  schemaVersion: typeof WORKLIST_SCHEMA_VERSION;
  kind: 'resolve';
  /** False when the committed outputs lag behind the code; run glirastes tools refresh. */
  outputsCurrent: boolean;
  /** Findings that stop the whole refresh; fix them first. */
  blocking: BlockingFinding[];
  items: ResolveWorkItem[];
  next: string;
}

/** Stage-1 codes a coding agent resolves with an entry in tool-resolutions.json. */
const RESOLUTION_CODES: ReadonlySet<string> = new Set([
  'input-contract-unresolved',
  'input-role-unclear',
  'input-role-unsupported',
  'schema-json-unavailable',
]);

/** Stage-1 codes resolved in app code next to the handler or registration. */
const APP_CODE_CODES: ReadonlySet<string> = new Set([
  'parameter-collision',
  'schema-not-exported',
  'schema-module-unloadable',
  'schema-content-rejected',
  'contract-effect-invalid',
  'handler-unresolved',
  'navigation-bridge-missing',
  'ui-action-payload-untyped',
  'ui-action-import-unresolved',
  'ui-action-contract-conflict',
  'ui-action-contract-unprobed',
  'ui-action-contract-mismatch',
  'ui-action-effect-invalid',
  'ui-action-effect-conflict',
  'ui-action-effect-contradicted',
  'ui-action-route-invalid',
  'ui-action-route-conflict',
  'ui-action-indirect',
  'filter-keys-capped',
  'input-schema-not-object',
  'ui-control-contract-mismatch',
  // OpenAPI x-glirastes-* values, fixed in the backend that writes the export.
  'tool-marker-invalid',
  'opt-in-excluded',
  'tool-group-invalid',
  'tool-roles-invalid',
  'max-result-chars-invalid',
  'query-style-unsupported',
  'output-allowed-fields-invalid',
  'output-denied-fields-invalid',
  'output-default-fields-invalid',
  'output-field-unknown',
  'output-default-fields-outside-allowed',
  'output-default-fields-denied',
  'output-schema-unprojected',
  // A name (contract id or x-glirastes-name) taken from another tool, fixed where it is declared.
  'definition-id-reassigned',
]);

/**
 * Warnings about code stage 1 had to leave out or ignore (a client action
 * with a computed or reserved id, a contract id or presentation it cannot
 * use). They name a file, not always a tool, and are fixed in app code.
 */
const DROPPED_CODES: ReadonlySet<string> = new Set([
  'ui-action-id-dynamic',
  'ui-action-id-invalid',
  'ui-action-id-reserved',
  'definition-id-invalid',
  'contract-presentation-invalid',
]);

/**
 * OpenAPI marker findings on an operation that never became a tool (excluded
 * by a rule, or left out by `selection: 'opt-in'`). They carry the source
 * document as `expected.file` and are fixed there, in the backend's export.
 */
const SOURCE_DOCUMENT_CODES: ReadonlySet<string> = new Set([
  'tool-marker-invalid',
  'opt-in-excluded',
]);

/** Codes only the developer resolves, through `glirastes tools policy`. */
const DEVELOPER_CODES: ReadonlySet<string> = new Set([
  'ui-action-write-unproven',
  'risk-lower-available',
  'policy-entry-orphaned',
  'override-lapsed-risk-raised',
  'policy-roles-disjoint',
  'E-POLICY-002',
]);

/** What the agent does with a stale entry a person wrote or reviewed. */
const STALE_HUMAN_ENTRY_ACTION = 'A person wrote or reviewed this tool-resolutions.json entry: leave it unchanged and report it for review. '
  + 'The developer renews it for the changed interface (evidence.interfaceDigest) or removes it, then runs glirastes tools refresh.';

/** Drift of the committed outputs is reported by `outputsCurrent`, so it is no blocking finding. */
const IGNORED_FOR_LISTS: ReadonlySet<string> = new Set(['tool-outputs-drift']);

function evidenceOf(tool: ToolsPipelineTool): WorklistEvidence {
  return {
    route: tool.route,
    executionKind: tool.executionKind,
    params: tool.params,
    interfaceDigest: tool.interfaceDigest,
    riskClass: tool.riskClass,
    requiresApproval: tool.requiresApproval,
    enabled: tool.enabled,
    contractSource: tool.contract?.source ?? null,
    schemaQuality: tool.schemaQuality,
    descriptionOrigin: tool.descriptionOrigin,
  };
}

/** `tools["<stableKey>"]`: the key path inside `tool-resolutions.json` and `tool-policy.json`. */
export function toolKey(stableKey: string): string {
  return `tools[${JSON.stringify(stableKey)}]`;
}

/** `tools[stableKey="<stableKey>"]`: `tool-semantics.json` holds a list, so an entry is named by its stable key. */
export function semanticsKey(stableKey: string): string {
  return `tools[stableKey=${JSON.stringify(stableKey)}]`;
}

/** An input schema skeleton from the code evidence: every parameter the handler reads, types left to the agent. */
export function inputSchemaSkeleton(tool: ToolsPipelineTool): Record<string, unknown> {
  const params = tool.params ?? tool.contract?.params;
  const names = params
    ? [...params.path, ...params.query, ...(params.body === 'opaque' ? [] : params.body)]
    : [];
  const properties = Object.fromEntries([...new Set(names)].sort(compareCodeUnits)
    .map((name) => [name, { description: `<what ${name} means; add type, format, enum or bounds the code shows>` }]));
  return {
    type: 'object',
    properties,
    ...(params && params.path.length > 0 ? { required: [...params.path].sort(compareCodeUnits) } : {}),
    additionalProperties: false,
  };
}

/** The entry an agent writes into tool-resolutions.json for one tool. */
export function resolutionEntryTemplate(tool: ToolsPipelineTool): Record<string, unknown> {
  return {
    origin: 'agent',
    model: MODEL_PLACEHOLDER,
    interfaceDigest: tool.interfaceDigest ?? '<run glirastes tools refresh first>',
    input: { jsonSchema: inputSchemaSkeleton(tool) },
  };
}

function layoutFiles(tool: ToolsPipelineTool): string[] {
  return tool.files.length > 0 ? tool.files : ['src/app/layout.tsx'];
}

/** The entry a rejected or invalid finding names, in the file and notation it lives in. */
function entryTarget(finding: ToolFinding): WorklistTarget {
  const semantics = finding.code === 'tool-semantics-invalid' || finding.message.includes('tool-semantics.json')
    || finding.subjectRef.startsWith(TOOLS_PATHS.semantics);
  const file = semantics ? TOOLS_PATHS.semantics : TOOLS_PATHS.resolutions;
  if (finding.subjectRef.startsWith('.glirastes/')) return { kind: 'file', file, key: finding.subjectRef };
  return { kind: 'file', file, key: semantics ? semanticsKey(finding.subjectRef) : toolKey(finding.subjectRef) };
}

function developerCommand(code: string, tool: ToolsPipelineTool | undefined, subject: string): string {
  const name = tool?.definitionId ?? subject;
  switch (code) {
    case 'ui-action-write-unproven':
      return `glirastes tools policy raise ${name} write`;
    case 'risk-lower-available':
      return `glirastes tools policy accept ${name}`;
    case 'policy-entry-orphaned':
      return `glirastes tools policy reset ${JSON.stringify(subject)}`;
    default:
      return `glirastes tools policy show ${name}`;
  }
}

function resolveItem(finding: ToolFinding, tool: ToolsPipelineTool | undefined): ResolveWorkItem | undefined {
  const { code } = finding;
  const base = {
    tool: tool?.definitionId ?? finding.subjectRef,
    stableKey: tool?.stableKey ?? finding.subjectRef,
    toolId: tool?.toolId ?? null,
    code,
    severity: finding.severity,
    message: finding.message,
    files: tool?.files ?? [],
    evidence: tool ? evidenceOf(tool) : null,
    nextAction: finding.nextAction,
  };
  if (DEVELOPER_CODES.has(code)) {
    // A reviewed local entry already answers the D4 question for this tool.
    if (code === 'ui-action-write-unproven' && tool?.localPolicy) return undefined;
    return { ...base, owner: 'developer', target: { kind: 'developer', command: developerCommand(code, tool, finding.subjectRef) } };
  }
  if (code === 'resolution-rejected' || code === 'tool-semantics-invalid') {
    return { ...base, owner: 'agent', target: entryTarget(finding) };
  }
  if (code === 'semantics-entry-orphaned') {
    // `GET /api/tags` for a stableKey entry, `.glirastes/tool-semantics.json#tags.list` for a name-only one.
    const prefix = `${TOOLS_PATHS.semantics}#`;
    const key = finding.subjectRef.startsWith(prefix)
      ? `tools[name=${JSON.stringify(finding.subjectRef.slice(prefix.length))}]`
      : semanticsKey(finding.subjectRef);
    return { ...base, owner: 'agent', target: { kind: 'file', file: TOOLS_PATHS.semantics, key } };
  }
  if (code === 'mcp-tool-names-invalid') {
    const key = finding.subjectRef.startsWith('.glirastes/') ? finding.subjectRef : toolKey(finding.subjectRef);
    return { ...base, owner: 'agent', target: { kind: 'file', file: TOOLS_PATHS.mcpToolNames, key } };
  }
  if (code === 'output-denied-key-unmatched') {
    // tools.json is developer-owned: a person checks the pattern.
    return { ...base, owner: 'developer', target: { kind: 'review', file: TOOLS_PATHS.config, key: 'output.deniedFields' } };
  }
  if (code === 'auth-evidence-missing') {
    return {
      ...base,
      owner: 'agent',
      target: { kind: 'file', file: TOOLS_PATHS.resolutions, key: 'conventions.authHelpers' },
      expected: { conventions: { authHelpers: ['<name of the session or auth helper this handler calls>'] } },
    };
  }
  if (code === 'ui-control-unbound' && finding.expected !== undefined) {
    // No tool yet: the agent adds the proposed client action where the state lives.
    const expected = finding.expected as { file?: unknown };
    const files = typeof expected.file === 'string' ? [expected.file] : [finding.subjectRef.replace(/#[^#]*$/, '')];
    return { ...base, owner: 'agent', target: { kind: 'app-code', files }, expected: finding.expected };
  }
  if (DROPPED_CODES.has(code)) {
    // `src/a.tsx:12` or `src/a.tsx` when no tool exists for the registration.
    const files = tool ? tool.files : [finding.subjectRef.replace(/:\d+$/, '')];
    return { ...base, owner: 'agent', target: { kind: 'app-code', files } };
  }
  if (!tool && SOURCE_DOCUMENT_CODES.has(code)) {
    // No tool exists for the operation: the item points at the OpenAPI document that declares the marker.
    const file = (finding.expected as { file?: unknown } | undefined)?.file;
    if (typeof file !== 'string') return undefined;
    return { ...base, files: [file], owner: 'agent', target: { kind: 'app-code', files: [file] } };
  }
  if (!tool) return undefined;
  if (code === 'contract-stale') {
    // A stale descriptive contract.ts is renewed in app code.
    if (tool.contract?.source === 'contract-module' && !finding.message.includes('tool-resolutions.json')) {
      return { ...base, owner: 'agent', target: { kind: 'app-code', files: tool.files } };
    }
    // Only a human (or reviewed and locked) tool-resolutions.json entry turns
    // contract-stale; a stale agent entry is `enrichment-stale`. No agent
    // template may replace it: the person who wrote it renews or removes it.
    return {
      ...base,
      owner: 'developer',
      target: { kind: 'review', file: TOOLS_PATHS.resolutions, key: toolKey(tool.stableKey) },
      nextAction: STALE_HUMAN_ENTRY_ACTION,
    };
  }
  if (RESOLUTION_CODES.has(code)) {
    return {
      ...base,
      owner: 'agent',
      target: { kind: 'file', file: TOOLS_PATHS.resolutions, key: toolKey(tool.stableKey) },
      expected: resolutionEntryTemplate(tool),
    };
  }
  if (APP_CODE_CODES.has(code)) {
    const files = code === 'navigation-bridge-missing' ? layoutFiles(tool) : tool.files;
    return { ...base, owner: 'agent', target: { kind: 'app-code', files } };
  }
  return undefined;
}

function compareItems(left: ResolveWorkItem, right: ResolveWorkItem): number {
  return compareCodeUnits(left.tool, right.tool) || compareCodeUnits(left.code, right.code)
    || compareCodeUnits(left.message, right.message);
}

/** Everything stage 1 could not decide, for `glirastes tools resolve --print`. */
export function buildResolveWorklist(result: ToolsPipelineResult): ResolveWorklist {
  const tools = new Map((result.tools ?? []).map((tool) => [tool.stableKey, tool] as const));
  const blocking = result.findings
    .filter((finding) => finding.severity === 'error' && !IGNORED_FOR_LISTS.has(finding.code)
      && !DEVELOPER_CODES.has(finding.code))
    .map(({ code, subjectRef, message, nextAction }) => ({ code, subjectRef, message, nextAction }));
  const seen = new Set<string>();
  const items: ResolveWorkItem[] = [];
  for (const finding of result.findings) {
    const key = `${finding.code}|${finding.subjectRef}|${finding.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const item = resolveItem(finding, tools.get(finding.subjectRef));
    if (item) items.push(item);
  }
  return {
    schemaVersion: WORKLIST_SCHEMA_VERSION,
    kind: 'resolve',
    outputsCurrent: result.driftPaths.length === 0 && blocking.length === 0,
    blocking,
    items: items.sort(compareItems),
    next: 'Work through items owned by "agent", show items owned by "developer" to the developer, then run glirastes tools refresh and glirastes tools resolve --print again until no item is left.',
  };
}

export type DescribeGap =
  | 'description-templated'
  | 'contract-derived'
  | 'output-contract-opaque'
  | 'filter-domain-open'
  | 'synonyms-missing'
  | 'examples-missing'
  | 'field-labels-missing'
  | 'semantics-stale'
  | 'enrichment-stale'
  | 'routing-ambiguous'
  | 'requested';

export interface DescribeWorkItem {
  tool: string;
  stableKey: string;
  toolId: string;
  module: string;
  gaps: DescribeGap[];
  files: string[];
  evidence: WorklistEvidence;
  /** Fields a human wrote, the code supplies or a review locked; leave them as they are. */
  protectedFields: string[];
  /** Required languages that still lack 3–5 example sentences. */
  missingExamples: string[];
  /** Example sentences that do not find this tool (`tools eval`). */
  routing: RoutingSentenceFailure[];
  targets: {
    semantics: { file: string; key: string; expected: Record<string, unknown> };
    schema?: { file: string; key: string; expected: Record<string, unknown> };
    contract?: { file: string; expected: string };
  };
}

export interface DescribeWorklist {
  schemaVersion: typeof WORKLIST_SCHEMA_VERSION;
  kind: 'describe';
  outputsCurrent: boolean;
  blocking: BlockingFinding[];
  /** Languages every tool needs synonyms and examples in: the app language and English. */
  languages: string[];
  writeContracts: boolean;
  /** Tools of one module are described together, so similar tools set themselves apart. */
  modules: Array<{ module: string; tools: string[] }>;
  items: DescribeWorkItem[];
  next: string;
}

export interface DescribeWorklistOptions {
  root: string;
  locale: string;
  languages: string[];
  /** Named tools (definition id or stable key); empty means every tool with a gap. */
  tools?: ReadonlyArray<string>;
  all?: boolean;
  writeContracts?: boolean;
}

const FINDING_GAPS: ReadonlyArray<DescribeGap> = ['output-contract-opaque', 'filter-domain-open', 'enrichment-stale'];

function parsed<T>(raw: string | undefined, schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }): T | undefined {
  if (raw === undefined) return undefined;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

/** Example sentences that miss their tool, from the outputs the frozen run rendered. */
function routingFailures(result: ToolsPipelineResult): Map<string, RoutingSentenceFailure[]> {
  const artifact = parsed(result.outputs[TOOLS_PATHS.setupArtifact], AppSetupArtifactSchema);
  const contracts = parsed(result.outputs[TOOLS_PATHS.contracts], ToolContractsFileSchema);
  if (!artifact || !contracts) return new Map();
  return new Map(evaluateRouting({ artifact, contracts: contracts.tools }).tools
    .filter((tool) => tool.failures.length > 0)
    .map((tool) => [tool.stableKey, tool.failures] as const));
}

/** The gaps stage 2 can close for one tool (spec 4.7 "Auslöser"). */
export function describeGaps(
  tool: ToolsPipelineTool,
  routing: ReadonlyArray<RoutingSentenceFailure> = [],
): DescribeGap[] {
  const gaps: DescribeGap[] = [];
  if (tool.descriptionOrigin === 'template') gaps.push('description-templated');
  if (tool.schemaQuality === 'field-names') gaps.push('contract-derived');
  for (const gap of FINDING_GAPS) {
    if (tool.findings.some((finding) => finding.code === gap)) gaps.push(gap);
  }
  if (!tool.semantics.hasSynonyms) gaps.push('synonyms-missing');
  if (tool.semantics.missingExamples.length > 0) gaps.push('examples-missing');
  if ((tool.semantics.missingFieldLabels?.length ?? 0) > 0) gaps.push('field-labels-missing');
  if (tool.semantics.stale) gaps.push('semantics-stale');
  if (routing.length > 0) gaps.push('routing-ambiguous');
  return gaps;
}

function perLanguage<T>(languages: ReadonlyArray<string>, value: (language: string) => T): Record<string, T> {
  return Object.fromEntries(languages.map((language) => [language, value(language)]));
}

/** The tool-semantics.json entry an agent writes, without the fields it must leave alone. */
export function semanticsEntryTemplate(tool: ToolsPipelineTool, options: Pick<DescribeWorklistOptions, 'locale' | 'languages'>): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    description: '<in English: what the tool does, when it fits, and which tool fits better for similar requests>',
    title: perLanguage(options.languages, () => '<short title, e.g. "Aufgaben auflisten" / "List tasks">'),
    module: tool.module,
    usageHints: ['<when to use it, in one sentence>'],
    presentation: {
      locale: options.locale,
      singular: '<one item, e.g. "Aufgabe">',
      plural: '<several items, e.g. "Aufgaben">',
      approval: '<the confirmation question, e.g. "Aufgabe anlegen?">',
    },
    synonyms: perLanguage(options.languages, () => ['<words users say for this, up to 20>']),
    examples: perLanguage(options.languages, () => ['<3 to 5 sentences a user would type>']),
    exampleCalls: [{ sentence: '<one of the examples>', input: '<arguments that match the input schema>' }],
    ...(tool.requiresApproval ? { approvalHint: '<when asking first matters most for this tool>' } : {}),
    ...(tool.chatFields && tool.chatFields.length > 0
      ? {
        fields: Object.fromEntries(tool.chatFields.map((field) => [field.name, {
          label: perLanguage(options.languages, () => '<the field label in the chat form, e.g. "Rolle" / "Role">'),
          ...(field.options
            ? { options: Object.fromEntries(field.options.map((value) => [value, perLanguage(options.languages, () => `<what users call ${value}>`)])) }
            : {}),
        }])),
      }
      : {}),
  };
  const open = SEMANTICS_FIELDS.filter((field) => field in fields && !tool.semantics.protectedFields.includes(field));
  return {
    stableKey: tool.stableKey,
    ...Object.fromEntries(open.map((field) => [field, fields[field]])),
    origin: Object.fromEntries(open.map((field) => [field, 'agent'])),
    agent: { model: MODEL_PLACEHOLDER, interfaceDigest: tool.interfaceDigest ?? '<run glirastes tools refresh first>' },
  };
}

function contractTemplate(tool: ToolsPipelineTool): string {
  const method = tool.route.split(' ')[0] ?? 'POST';
  const keys = inputSchemaSkeleton(tool).properties as Record<string, unknown>;
  const fields = Object.keys(keys).map((key) => `    ${JSON.stringify(key)}: z.unknown() /* the real type */,`);
  return [
    "import { z } from 'zod';",
    '',
    '/** Describes the handler next to it; the generator binds it to the current interface. */',
    'export const contract = {',
    `  ${method}: {`,
    '    input: z.object({',
    ...fields.map((line) => `  ${line}`),
    '    }).strict(),',
    '    output: z.object({ /* what the handler returns */ }),',
    "    description: '<what the endpoint does>',",
    '  },',
    '};',
    '',
  ].join('\n');
}

function describeItem(
  tool: ToolsPipelineTool,
  gaps: DescribeGap[],
  routing: RoutingSentenceFailure[],
  options: DescribeWorklistOptions,
): DescribeWorkItem {
  const schemaGap = gaps.includes('contract-derived') || gaps.includes('enrichment-stale') || gaps.includes('output-contract-opaque');
  const sourceFile = tool.executionKind === 'endpoint' ? tool.files.find((file) => /(^|\/)route\.[cm]?[jt]sx?$/.test(file)) : undefined;
  const contractFile = sourceFile ? posix.join(posix.dirname(sourceFile), 'contract.ts') : undefined;
  const writeContract = options.writeContracts === true && gaps.includes('contract-derived')
    && contractFile !== undefined && !existsSync(resolve(options.root, contractFile));
  return {
    tool: tool.definitionId,
    stableKey: tool.stableKey,
    toolId: tool.toolId,
    module: tool.module,
    gaps,
    files: tool.files,
    evidence: evidenceOf(tool),
    protectedFields: [...tool.semantics.protectedFields],
    missingExamples: [...tool.semantics.missingExamples],
    routing,
    targets: {
      semantics: { file: TOOLS_PATHS.semantics, key: semanticsKey(tool.stableKey), expected: semanticsEntryTemplate(tool, options) },
      ...(schemaGap && tool.executionKind === 'endpoint'
        ? {
          schema: {
            file: TOOLS_PATHS.resolutions,
            key: toolKey(tool.stableKey),
            expected: {
              ...resolutionEntryTemplate(tool),
              ...(gaps.includes('output-contract-opaque') ? { output: { jsonSchema: { type: 'object', properties: {}, description: '<the response shape the handler returns>' } } } : {}),
            },
          },
        }
        : {}),
      ...(writeContract ? { contract: { file: contractFile!, expected: contractTemplate(tool) } } : {}),
    },
  };
}

/** Stage-2 work for `glirastes tools describe --print`: descriptions, typed schemas, synonyms, examples. */
export function buildDescribeWorklist(result: ToolsPipelineResult, options: DescribeWorklistOptions): DescribeWorklist {
  const resolveList = buildResolveWorklist(result);
  const routing = routingFailures(result);
  const requested = new Set(options.tools ?? []);
  const items = (result.tools ?? [])
    .filter((tool) => tool.contract !== null)
    .map((tool) => {
      const failures = routing.get(tool.stableKey) ?? [];
      const named = requested.has(tool.definitionId) || requested.has(tool.stableKey);
      const gaps = describeGaps(tool, failures);
      if (requested.size > 0 && !named) return undefined;
      if (gaps.length === 0 && !named && !options.all) return undefined;
      return describeItem(tool, gaps.length > 0 ? gaps : ['requested'], failures, options);
    })
    .filter((item): item is DescribeWorkItem => item !== undefined)
    .sort((left, right) => compareCodeUnits(left.module, right.module) || compareCodeUnits(left.tool, right.tool));
  const modules = new Map<string, string[]>();
  for (const item of items) modules.set(item.module, [...modules.get(item.module) ?? [], item.tool]);
  return {
    schemaVersion: WORKLIST_SCHEMA_VERSION,
    kind: 'describe',
    outputsCurrent: resolveList.outputsCurrent,
    blocking: resolveList.blocking,
    languages: [...options.languages],
    writeContracts: options.writeContracts === true,
    modules: [...modules].map(([module, tools]) => ({ module, tools })),
    items,
    next: 'Describe one module at a time, fill only the open fields, then run glirastes tools refresh, glirastes tools eval and glirastes tools describe --print again.',
  };
}
