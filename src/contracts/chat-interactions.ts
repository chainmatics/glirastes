/**
 * Declarative chat interactions: `@` entities and `/` commands a target app
 * offers in its chat. `glirastes tools refresh` derives them from the code
 * (`chatInteractions` in the generated module), `.glirastes/chat-interactions.json`
 * or app code override them, and React and `<glirastes-chat>` turn them into
 * completion providers. Plain JSON, dependency-free and bounded: the same
 * data travels from the generator through the chat handler to the browser.
 */
import {
  CHAT_COMMAND_ID_PATTERN,
  CHAT_COMMAND_TOOL_PATTERN,
  serializeChatCommandArgs,
} from './chat-command.js';
import { isLanguageTag, MAX_TEXT_LANGUAGES, resolveLocalizedText } from './localized-text.js';

/** A BCP-47 language tag; `de` and `en` have built-in texts. */
export type ChatLocaleCode = 'de' | 'en' | (string & {});
/** One text, or one per BCP-47 language tag; see `chatText` for the fallback. */
export type ChatText = string | { readonly de?: string; readonly en?: string; readonly [language: string]: string | undefined };

export interface ChatInteractionArg {
  /** Argument name, a dotted path for nested values (`params.taskId`). */
  readonly name: string;
  readonly label: ChatText;
  readonly required?: boolean;
  /** The value is the id of an entity of this type, picked with `@`. */
  readonly entity?: string;
  /** Closed set of values. */
  readonly options?: ReadonlyArray<string>;
  /** Display text per value of `options`; the value itself is what the command receives. */
  readonly optionLabels?: Readonly<Record<string, ChatText>>;
}

/** Runs a catalog tool directly, without a model call. `ui` marks a generated UI tool. */
export interface ChatToolRun {
  readonly kind: 'tool' | 'ui';
  /** Catalog definition id, e.g. `ui.navigate`. */
  readonly tool: string;
  /** Fixed arguments, merged below the user's arguments. */
  readonly args?: Readonly<Record<string, unknown>>;
}

/** Inserts a prepared instruction that the model carries out. */
export interface ChatPromptRun {
  readonly kind: 'prompt';
  readonly prompt: ChatText;
}

export type ChatCommandRun = ChatToolRun | ChatPromptRun;

export interface ChatCommandData {
  readonly id: string;
  readonly label: ChatText;
  readonly description?: ChatText;
  readonly keywords?: ReadonlyArray<string>;
  /** Icon name (`[a-z0-9-]`), resolved by the app's theme. */
  readonly icon?: string;
  readonly args?: ReadonlyArray<ChatInteractionArg>;
  readonly run: ChatCommandRun;
}

/** Entity search through a read endpoint of the app, with the user's session. */
export interface ChatEntitySearchData {
  /** The read tool behind the search; the chat handler hides the search when it is not allowed. */
  readonly tool: string;
  /** App-internal collection path, e.g. `/api/tasks`. */
  readonly path: string;
  readonly queryParam: string;
  /** Where the item list sits in the response; empty when the response is the list. */
  readonly itemsPath: ReadonlyArray<string>;
  readonly idField: string;
  readonly labelField: string;
  readonly descriptionField?: string;
  readonly limitParam?: string;
}

export interface ChatEntityActionData {
  readonly id: string;
  readonly label: ChatText;
  /** Argument that receives the entity id (dotted path). */
  readonly entityArg: string;
  readonly args?: ReadonlyArray<ChatInteractionArg>;
  readonly run: ChatToolRun;
  /** Deletes or otherwise destroys the entity; such actions stay last in the menu. */
  readonly destructive?: boolean;
}

/**
 * Further names of an entity type for the `@<type>:` filter: one list for
 * every language, or one list per BCP-47 language tag. A name has no
 * whitespace and no colon.
 */
export type ChatEntityAliases =
  | ReadonlyArray<string>
  | { readonly [language: string]: ReadonlyArray<string> | undefined };

export interface ChatEntityData {
  /** Mention type, e.g. `task`. */
  readonly type: string;
  readonly label: ChatText;
  /** Names besides the label that select this type in `@<type>:<text>`. */
  readonly aliases?: ChatEntityAliases;
  readonly icon?: string;
  readonly search?: ChatEntitySearchData;
  readonly actions?: ReadonlyArray<ChatEntityActionData>;
}

export interface ChatInteractionsData {
  readonly schemaVersion: 1;
  readonly entities: ReadonlyArray<ChatEntityData>;
  readonly commands: ReadonlyArray<ChatCommandData>;
}

export interface ChatCommandOverride extends Partial<Omit<ChatCommandData, 'id'>> {
  readonly hidden?: boolean;
}

export interface ChatEntityActionOverride extends Partial<Omit<ChatEntityActionData, 'id'>> {
  readonly hidden?: boolean;
}

export interface ChatEntityOverride extends Partial<Omit<ChatEntityData, 'type' | 'actions'>> {
  readonly hidden?: boolean;
  readonly actions?: Readonly<Record<string, ChatEntityActionOverride>>;
}

/** `.glirastes/chat-interactions.json`: written by people or skills, never by the generator. */
export interface ChatInteractionOverrides {
  readonly schemaVersion: 1;
  readonly entities?: Readonly<Record<string, ChatEntityOverride>>;
  readonly commands?: Readonly<Record<string, ChatCommandOverride>>;
}

export const CHAT_INTERACTION_LIMITS = Object.freeze({
  entities: 50,
  commands: 300,
  actionsPerEntity: 20,
  args: 12,
  options: 50,
  keywords: 20,
  labelLength: 200,
  descriptionLength: 500,
  promptLength: 2_000,
  aliasesPerLanguage: 10,
  aliasLength: 60,
});

export const CHAT_ENTITY_TYPE_PATTERN = /^[a-z][a-z0-9_-]{0,39}$/;
/** A name of an entity type in the `@<type>:` filter: no whitespace, no colon, no control character. */
export const CHAT_ENTITY_ALIAS_PATTERN = /^[^\s:\u0000-\u001F\u007F]{1,60}$/u;
const FIELD = /^[A-Za-z_][\w-]{0,63}$/;
const ARG_SEGMENT = /^[A-Za-z_$][\w$-]{0,63}$/;
const ICON = /^[a-z0-9][a-z0-9-]{0,39}$/;
const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

export class ChatInteractionsError extends Error {
  constructor(readonly issues: ReadonlyArray<string>) {
    super(`Invalid chat interactions: ${issues.slice(0, 5).join('; ')}`);
    this.name = 'ChatInteractionsError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for a dotted argument path that can never reach an object prototype. */
export function isChatArgumentPath(name: unknown): name is string {
  if (typeof name !== 'string' || name.length > 200) return false;
  const segments = name.split('.');
  return segments.length <= 4
    && segments.every((segment) => ARG_SEGMENT.test(segment) && !FORBIDDEN_SEGMENTS.has(segment));
}

/**
 * The text in `locale` (`pl-PL` finds `pl`), falling back to English, then
 * to the first language in code-unit order (German for a `{ de, en }` text).
 */
export function chatText(text: ChatText | undefined, locale: ChatLocaleCode = 'en'): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  const present = Object.fromEntries(Object.entries(text).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  return resolveLocalizedText(present, locale) ?? '';
}

const OPTION_IDENTIFIER = /^[a-z][a-z0-9]*(?:[_-][a-z0-9]+|[A-Z][a-z0-9]+)*$/;

/**
 * What the form and the sent message show for a value of `arg.options`: its
 * `optionLabels` text, else an identifier spelled as words (`in_bearbeitung`
 * → `In bearbeitung`); any other value as written.
 */
export function chatOptionLabel(arg: Pick<ChatInteractionArg, 'optionLabels'>, value: string, locale: ChatLocaleCode = 'en'): string {
  const own = arg.optionLabels && Object.hasOwn(arg.optionLabels, value) ? chatText(arg.optionLabels[value], locale) : '';
  if (own) return own;
  if (!OPTION_IDENTIFIER.test(value)) return value;
  const words = value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).map((word) => word.toLowerCase()).join(' ');
  return words[0]!.toUpperCase() + words.slice(1);
}

type Issues = string[];

function fail(issues: Issues, path: string, message: string): undefined {
  issues.push(`${path}: ${message}`);
  return undefined;
}

function checkKeys(value: Record<string, unknown>, allowed: ReadonlyArray<string>, path: string, issues: Issues): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) issues.push(`${path}.${key}: unknown field`);
  }
}

function boundedString(value: unknown, max: number, path: string, issues: Issues): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000B-\u001F]/.test(value)) {
    return fail(issues, path, `a non-blank string of at most ${max} characters`);
  }
  return value;
}

function text(value: unknown, max: number, path: string, issues: Issues): ChatText | undefined {
  if (typeof value === 'string') return boundedString(value, max, path, issues);
  if (!isRecord(value)) return fail(issues, path, 'a string or one text per language ({ de, en, pl, … })');
  const result: Record<string, string> = {};
  const languages = Object.keys(value);
  if (languages.length > MAX_TEXT_LANGUAGES) return fail(issues, path, `at most ${MAX_TEXT_LANGUAGES} languages`);
  for (const language of languages) {
    if (!isLanguageTag(language)) {
      issues.push(`${path}.${language.length <= 35 && /^[\w-]+$/.test(language) ? language : '<key>'}: not a BCP-47 language tag`);
      continue;
    }
    if (value[language] === undefined) continue;
    const entry = boundedString(value[language], max, `${path}.${language}`, issues);
    if (entry !== undefined) result[language] = entry;
  }
  if (Object.keys(result).length === 0) return fail(issues, path, 'needs at least one language');
  return result;
}

function aliasList(value: unknown, path: string, issues: Issues): string[] | undefined {
  const parsed = list(value, CHAT_INTERACTION_LIMITS.aliasesPerLanguage, path, issues, (entry, entryPath) => (
    typeof entry === 'string' && CHAT_ENTITY_ALIAS_PATTERN.test(entry)
      ? entry
      : fail(issues, entryPath, `a name of at most ${CHAT_INTERACTION_LIMITS.aliasLength} characters without whitespace or colon`)
  ));
  return parsed && parsed.length > 0 ? parsed : undefined;
}

function aliases(value: unknown, path: string, issues: Issues): ChatEntityAliases | undefined {
  if (Array.isArray(value)) return aliasList(value, path, issues);
  if (!isRecord(value)) return fail(issues, path, 'a list of names or one list per language ({ de: […], pl: […] })');
  const languages = Object.keys(value);
  if (languages.length > MAX_TEXT_LANGUAGES) return fail(issues, path, `at most ${MAX_TEXT_LANGUAGES} languages`);
  const result: Record<string, string[]> = {};
  for (const language of languages) {
    if (!isLanguageTag(language)) {
      issues.push(`${path}.${language.length <= 35 && /^[\w-]+$/.test(language) ? language : '<key>'}: not a BCP-47 language tag`);
      continue;
    }
    if (value[language] === undefined) continue;
    const entry = aliasList(value[language], `${path}.${language}`, issues);
    if (entry) result[language] = entry;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function pattern(value: unknown, regex: RegExp, path: string, issues: Issues): string | undefined {
  return typeof value === 'string' && regex.test(value) ? value : fail(issues, path, `must match ${regex}`);
}

function list<T>(
  value: unknown,
  max: number,
  path: string,
  issues: Issues,
  item: (entry: unknown, path: string) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(value) || value.length > max) return fail(issues, path, `an array of at most ${max} entries`);
  const result: T[] = [];
  value.forEach((entry, index) => {
    const parsed = item(entry, `${path}[${index}]`);
    if (parsed !== undefined) result.push(parsed);
  });
  return result;
}

function fixedArgs(value: unknown, path: string, issues: Issues): Record<string, unknown> | undefined {
  if (serializeChatCommandArgs(value) === undefined) return fail(issues, path, 'a JSON object of at most 2000 characters');
  return value as Record<string, unknown>;
}

/** Texts keyed by a value of `options`; a key outside them is an issue, not silently kept. */
function optionTexts(
  value: unknown,
  options: ReadonlyArray<string> | undefined,
  path: string,
  issues: Issues,
): Record<string, ChatText> | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object of texts by option value');
  if (!options) return fail(issues, path, 'needs options');
  const keys = Object.keys(value);
  if (keys.length > CHAT_INTERACTION_LIMITS.options) return fail(issues, path, `at most ${CHAT_INTERACTION_LIMITS.options} entries`);
  const result: Record<string, ChatText> = {};
  for (const key of keys) {
    if (!options.includes(key)) {
      issues.push(`${path}.${key.length <= 100 && /^[\w.-]+$/.test(key) ? key : '<key>'}: not one of the options`);
      continue;
    }
    const entry = text(value[key], CHAT_INTERACTION_LIMITS.labelLength, `${path}.${key}`, issues);
    if (entry !== undefined) Object.defineProperty(result, key, { value: entry, enumerable: true, writable: true, configurable: true });
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function arg(value: unknown, path: string, issues: Issues): ChatInteractionArg | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['name', 'label', 'required', 'entity', 'options', 'optionLabels'], path, issues);
  if (!isChatArgumentPath(value.name)) return fail(issues, `${path}.name`, 'a dotted argument path');
  const label = text(value.label, CHAT_INTERACTION_LIMITS.labelLength, `${path}.label`, issues);
  if (value.required !== undefined && typeof value.required !== 'boolean') fail(issues, `${path}.required`, 'a boolean');
  const entity = value.entity === undefined ? undefined : pattern(value.entity, CHAT_ENTITY_TYPE_PATTERN, `${path}.entity`, issues);
  const options = value.options === undefined
    ? undefined
    : list(value.options, CHAT_INTERACTION_LIMITS.options, `${path}.options`, issues,
      (entry, entryPath) => boundedString(entry, 100, entryPath, issues));
  const optionLabels = value.optionLabels === undefined
    ? undefined
    : optionTexts(value.optionLabels, options, `${path}.optionLabels`, issues);
  if (label === undefined) return undefined;
  return {
    name: value.name,
    label,
    ...(value.required === true ? { required: true } : {}),
    ...(entity ? { entity } : {}),
    ...(options ? { options } : {}),
    ...(optionLabels ? { optionLabels } : {}),
  };
}

function args(value: unknown, path: string, issues: Issues): ChatInteractionArg[] | undefined {
  const parsed = list(value, CHAT_INTERACTION_LIMITS.args, path, issues, (entry, entryPath) => arg(entry, entryPath, issues));
  if (parsed && new Set(parsed.map((entry) => entry.name)).size !== parsed.length) {
    return fail(issues, path, 'argument names must be unique');
  }
  return parsed;
}

function toolRun(value: unknown, path: string, issues: Issues): ChatToolRun | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['kind', 'tool', 'args'], path, issues);
  if (value.kind !== 'tool' && value.kind !== 'ui') return fail(issues, `${path}.kind`, "'tool' or 'ui'");
  const tool = pattern(value.tool, CHAT_COMMAND_TOOL_PATTERN, `${path}.tool`, issues);
  const fixed = value.args === undefined ? undefined : fixedArgs(value.args, `${path}.args`, issues);
  if (tool === undefined) return undefined;
  return { kind: value.kind, tool, ...(fixed ? { args: fixed } : {}) };
}

function commandRun(value: unknown, path: string, issues: Issues): ChatCommandRun | undefined {
  if (isRecord(value) && value.kind === 'prompt') {
    checkKeys(value, ['kind', 'prompt'], path, issues);
    const prompt = text(value.prompt, CHAT_INTERACTION_LIMITS.promptLength, `${path}.prompt`, issues);
    return prompt === undefined ? undefined : { kind: 'prompt', prompt };
  }
  return toolRun(value, path, issues);
}

const COMMAND_FIELDS = ['label', 'description', 'keywords', 'icon', 'args', 'run'] as const;

function commandFields(value: Record<string, unknown>, path: string, issues: Issues): Partial<ChatCommandData> {
  const result: Record<string, unknown> = {};
  if (value.label !== undefined) result.label = text(value.label, CHAT_INTERACTION_LIMITS.labelLength, `${path}.label`, issues);
  if (value.description !== undefined) {
    result.description = text(value.description, CHAT_INTERACTION_LIMITS.descriptionLength, `${path}.description`, issues);
  }
  if (value.keywords !== undefined) {
    result.keywords = list(value.keywords, CHAT_INTERACTION_LIMITS.keywords, `${path}.keywords`, issues,
      (entry, entryPath) => boundedString(entry, 60, entryPath, issues));
  }
  if (value.icon !== undefined) result.icon = pattern(value.icon, ICON, `${path}.icon`, issues);
  if (value.args !== undefined) result.args = args(value.args, `${path}.args`, issues);
  if (value.run !== undefined) result.run = commandRun(value.run, `${path}.run`, issues);
  return result as Partial<ChatCommandData>;
}

function command(value: unknown, path: string, issues: Issues): ChatCommandData | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['id', ...COMMAND_FIELDS], path, issues);
  const id = pattern(value.id, CHAT_COMMAND_ID_PATTERN, `${path}.id`, issues);
  const fields = commandFields(value, path, issues);
  if (value.label === undefined) fail(issues, `${path}.label`, 'required');
  if (value.run === undefined) fail(issues, `${path}.run`, 'required');
  if (id === undefined || fields.label === undefined || fields.run === undefined) return undefined;
  return { id, ...fields } as ChatCommandData;
}

function search(value: unknown, path: string, issues: Issues): ChatEntitySearchData | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['tool', 'path', 'queryParam', 'itemsPath', 'idField', 'labelField', 'descriptionField', 'limitParam'], path, issues);
  const tool = pattern(value.tool, CHAT_COMMAND_TOOL_PATTERN, `${path}.tool`, issues);
  const route = typeof value.path === 'string' && value.path.startsWith('/') && !value.path.startsWith('//')
    && value.path.length <= 512 && !/[?#\\:\s]/.test(value.path)
    && !value.path.split('/').some((segment) => segment === '.' || segment === '..')
    ? value.path
    : fail(issues, `${path}.path`, 'an app-internal path without parameters');
  const field = (key: string) => pattern(value[key], FIELD, `${path}.${key}`, issues);
  const queryParam = field('queryParam');
  const idField = field('idField');
  const labelField = field('labelField');
  const descriptionField = value.descriptionField === undefined ? undefined : field('descriptionField');
  const limitParam = value.limitParam === undefined ? undefined : field('limitParam');
  const itemsPath = list(value.itemsPath, 4, `${path}.itemsPath`, issues,
    (entry, entryPath) => pattern(entry, FIELD, entryPath, issues));
  if (!tool || !route || !queryParam || !idField || !labelField || !itemsPath) return undefined;
  return {
    tool, path: route, queryParam, itemsPath, idField, labelField,
    ...(descriptionField ? { descriptionField } : {}),
    ...(limitParam ? { limitParam } : {}),
  };
}

const ACTION_FIELDS = ['label', 'entityArg', 'args', 'run', 'destructive'] as const;

function actionFields(value: Record<string, unknown>, path: string, issues: Issues): Partial<ChatEntityActionData> {
  const result: Record<string, unknown> = {};
  if (value.label !== undefined) result.label = text(value.label, CHAT_INTERACTION_LIMITS.labelLength, `${path}.label`, issues);
  if (value.entityArg !== undefined) {
    result.entityArg = isChatArgumentPath(value.entityArg)
      ? value.entityArg
      : fail(issues, `${path}.entityArg`, 'a dotted argument path');
  }
  if (value.args !== undefined) result.args = args(value.args, `${path}.args`, issues);
  if (value.run !== undefined) result.run = toolRun(value.run, `${path}.run`, issues);
  if (value.destructive !== undefined) {
    result.destructive = typeof value.destructive === 'boolean'
      ? value.destructive
      : fail(issues, `${path}.destructive`, 'a boolean');
  }
  return result as Partial<ChatEntityActionData>;
}

function action(value: unknown, path: string, issues: Issues): ChatEntityActionData | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['id', ...ACTION_FIELDS], path, issues);
  const id = pattern(value.id, CHAT_COMMAND_ID_PATTERN, `${path}.id`, issues);
  const fields = actionFields(value, path, issues);
  for (const key of ['label', 'entityArg', 'run'] as const) {
    if (value[key] === undefined) fail(issues, `${path}.${key}`, 'required');
  }
  if (!id || fields.label === undefined || fields.entityArg === undefined || fields.run === undefined) return undefined;
  return { id, ...fields } as ChatEntityActionData;
}

function uniqueBy<T>(entries: ReadonlyArray<T>, key: (entry: T) => string, path: string, issues: Issues): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    const value = key(entry);
    if (seen.has(value)) issues.push(`${path}: duplicate ${value}`);
    seen.add(value);
  }
}

function entity(value: unknown, path: string, issues: Issues): ChatEntityData | undefined {
  if (!isRecord(value)) return fail(issues, path, 'an object');
  checkKeys(value, ['type', 'label', 'aliases', 'icon', 'search', 'actions'], path, issues);
  const type = pattern(value.type, CHAT_ENTITY_TYPE_PATTERN, `${path}.type`, issues);
  const label = text(value.label, CHAT_INTERACTION_LIMITS.labelLength, `${path}.label`, issues);
  const names = value.aliases === undefined ? undefined : aliases(value.aliases, `${path}.aliases`, issues);
  const icon = value.icon === undefined ? undefined : pattern(value.icon, ICON, `${path}.icon`, issues);
  const parsedSearch = value.search === undefined ? undefined : search(value.search, `${path}.search`, issues);
  const actions = value.actions === undefined
    ? undefined
    : list(value.actions, CHAT_INTERACTION_LIMITS.actionsPerEntity, `${path}.actions`, issues,
      (entry, entryPath) => action(entry, entryPath, issues));
  if (actions) uniqueBy(actions, (entry) => entry.id, `${path}.actions`, issues);
  if (!type || label === undefined) return undefined;
  return {
    type, label,
    ...(names ? { aliases: names } : {}),
    ...(icon ? { icon } : {}),
    ...(parsedSearch ? { search: parsedSearch } : {}),
    ...(actions ? { actions } : {}),
  };
}

/** Validates interaction data strictly; throws `ChatInteractionsError` listing every issue. */
export function parseChatInteractions(value: unknown): ChatInteractionsData {
  const issues: Issues = [];
  if (!isRecord(value)) throw new ChatInteractionsError(['$: an object']);
  checkKeys(value, ['schemaVersion', 'entities', 'commands'], '$', issues);
  if (value.schemaVersion !== 1) issues.push('$.schemaVersion: must be 1');
  const entities = list(value.entities, CHAT_INTERACTION_LIMITS.entities, '$.entities', issues,
    (entry, path) => entity(entry, path, issues)) ?? [];
  const commands = list(value.commands, CHAT_INTERACTION_LIMITS.commands, '$.commands', issues,
    (entry, path) => command(entry, path, issues)) ?? [];
  uniqueBy(entities, (entry) => entry.type, '$.entities', issues);
  uniqueBy(commands, (entry) => entry.id, '$.commands', issues);
  if (issues.length > 0) throw new ChatInteractionsError(issues);
  return { schemaVersion: 1, entities, commands };
}

function overrideMap<T>(
  value: unknown,
  path: string,
  keyPattern: RegExp,
  issues: Issues,
  entry: (value: Record<string, unknown>, path: string) => T,
): Record<string, T> | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return fail(issues, path, 'an object');
  const result: Record<string, T> = {};
  for (const [key, patch] of Object.entries(value)) {
    if (!keyPattern.test(key)) {
      issues.push(`${path}.${key}: invalid key`);
      continue;
    }
    if (!isRecord(patch)) {
      issues.push(`${path}.${key}: an object`);
      continue;
    }
    if (patch.hidden !== undefined && typeof patch.hidden !== 'boolean') issues.push(`${path}.${key}.hidden: a boolean`);
    result[key] = entry(patch, `${path}.${key}`);
  }
  return result;
}

/** Validates chat interaction overrides (`.glirastes/chat-interactions.json` or an object from code); throws `ChatInteractionsError`. */
export function parseChatInteractionOverrides(value: unknown): ChatInteractionOverrides {
  const issues: Issues = [];
  if (!isRecord(value)) throw new ChatInteractionsError(['$: an object']);
  checkKeys(value, ['schemaVersion', 'entities', 'commands'], '$', issues);
  if (value.schemaVersion !== 1) issues.push('$.schemaVersion: must be 1');
  const commands = overrideMap(value.commands, '$.commands', CHAT_COMMAND_ID_PATTERN, issues, (patch, path) => {
    checkKeys(patch, ['hidden', ...COMMAND_FIELDS], path, issues);
    return { ...(patch.hidden === true ? { hidden: true } : {}), ...commandFields(patch, path, issues) };
  });
  const entities = overrideMap(value.entities, '$.entities', CHAT_ENTITY_TYPE_PATTERN, issues, (patch, path) => {
    checkKeys(patch, ['hidden', 'label', 'aliases', 'icon', 'search', 'actions'], path, issues);
    const result: Record<string, unknown> = patch.hidden === true ? { hidden: true } : {};
    if (patch.label !== undefined) result.label = text(patch.label, CHAT_INTERACTION_LIMITS.labelLength, `${path}.label`, issues);
    if (patch.aliases !== undefined) {
      const names = aliases(patch.aliases, `${path}.aliases`, issues);
      if (names) result.aliases = names;
    }
    if (patch.icon !== undefined) result.icon = pattern(patch.icon, ICON, `${path}.icon`, issues);
    if (patch.search !== undefined) result.search = search(patch.search, `${path}.search`, issues);
    const actions = overrideMap(patch.actions, `${path}.actions`, CHAT_COMMAND_ID_PATTERN, issues, (actionPatch, actionPath) => {
      checkKeys(actionPatch, ['hidden', ...ACTION_FIELDS], actionPath, issues);
      return { ...(actionPatch.hidden === true ? { hidden: true } : {}), ...actionFields(actionPatch, actionPath, issues) };
    });
    if (actions) result.actions = actions;
    return result as ChatEntityOverride;
  });
  if (issues.length > 0) throw new ChatInteractionsError(issues);
  return {
    schemaVersion: 1,
    ...(entities ? { entities } : {}),
    ...(commands ? { commands } : {}),
  };
}

function withoutHidden<T extends { hidden?: boolean }>(patch: T): Omit<T, 'hidden'> {
  const { hidden: _hidden, ...rest } = patch;
  return rest;
}

function hasFields(patch: object, required: ReadonlyArray<string>): boolean {
  return required.every((key) => (patch as Record<string, unknown>)[key] !== undefined);
}

/** Where overrides come from, as the warnings name it: the handler and app code take them as an object. */
const OVERRIDES_SOURCE = 'chat interaction overrides (.glirastes/chat-interactions.json or the overrides passed in code)';

/**
 * Applies overrides to derived data: a patch replaces the fields it names,
 * `hidden: true` removes the entry, and a complete entry under a new id or
 * type is added (a command needs `label` and `run`, an action `label`,
 * `entityArg` and `run`, an entity `label` and a `search` or an action). A
 * patch under an id or type that is not derived and is no complete entry is
 * a stale patch, typically for a tool a refresh no longer derives: it is
 * ignored, with one console warning naming it, so the chat route still loads
 * and the entry keeps nothing. A `hidden: true` patch under an id or type
 * that is not derived hides nothing and is named in a second warning: a
 * renamed entry (an entity type that follows its declared identity renames
 * its action ids too) would otherwise show again unnoticed. The result is
 * validated again.
 */
export function mergeChatInteractions(
  base: ChatInteractionsData,
  overrides: ChatInteractionOverrides | undefined,
): ChatInteractionsData {
  if (!overrides) return parseChatInteractions(base);
  const ignored: string[] = [];
  const hiddenNothing: string[] = [];
  const commandPatches = overrides.commands ?? {};
  const commands: unknown[] = base.commands
    .filter((entry) => commandPatches[entry.id]?.hidden !== true)
    .map((entry) => ({ ...entry, ...withoutHidden(commandPatches[entry.id] ?? {}) }));
  const known = new Set(base.commands.map((entry) => entry.id));
  for (const [id, patch] of Object.entries(commandPatches)) {
    if (known.has(id)) continue;
    if (patch.hidden === true) hiddenNothing.push(`commands.${id}`);
    else if (hasFields(patch, ['label', 'run'])) commands.push({ id, ...withoutHidden(patch) });
    else ignored.push(`commands.${id}`);
  }
  const entityPatches = overrides.entities ?? {};
  const mergeActions = (
    actions: ReadonlyArray<ChatEntityActionData>,
    patches: Readonly<Record<string, ChatEntityActionOverride>>,
    path: string,
    stale: string[],
    unmatched: string[],
  ) => {
    const merged: unknown[] = actions
      .filter((entry) => patches[entry.id]?.hidden !== true)
      .map((entry) => ({ ...entry, ...withoutHidden(patches[entry.id] ?? {}) }));
    const ids = new Set(actions.map((entry) => entry.id));
    for (const [id, patch] of Object.entries(patches)) {
      if (ids.has(id)) continue;
      if (patch.hidden === true) unmatched.push(`${path}.actions.${id}`);
      else if (hasFields(patch, ['label', 'entityArg', 'run'])) merged.push({ id, ...withoutHidden(patch) });
      else stale.push(`${path}.actions.${id}`);
    }
    return (merged as ChatEntityActionData[])
      .map((entry, index) => ({ entry, index }))
      .sort((left, right) => (Number(left.entry.destructive === true) - Number(right.entry.destructive === true))
        || left.index - right.index)
      .map(({ entry }) => entry);
  };
  const entities: unknown[] = base.entities
    .filter((entry) => entityPatches[entry.type]?.hidden !== true)
    .map((entry) => {
      const patch = entityPatches[entry.type];
      if (!patch) return entry;
      const { actions: actionPatches, ...fields } = withoutHidden(patch);
      const { actions: current, ...rest } = entry;
      const actions = mergeActions(current ?? [], actionPatches ?? {}, `entities.${entry.type}`, ignored, hiddenNothing);
      return { ...rest, ...fields, ...(actions.length > 0 ? { actions } : {}) };
    });
  const types = new Set(base.entities.map((entry) => entry.type));
  for (const [type, patch] of Object.entries(entityPatches)) {
    if (types.has(type)) continue;
    if (patch.hidden === true) {
      hiddenNothing.push(`entities.${type}`);
      continue;
    }
    const { actions: actionPatches, ...fields } = withoutHidden(patch);
    const stale: string[] = [];
    const actions = mergeActions([], actionPatches ?? {}, `entities.${type}`, stale, hiddenNothing);
    if (hasFields(fields, ['label']) && (fields.search !== undefined || actions.length > 0)) {
      entities.push({ type, ...fields, ...(actions.length > 0 ? { actions } : {}) });
      ignored.push(...stale);
    } else {
      ignored.push(`entities.${type}`);
    }
  }
  if (ignored.length > 0) {
    console.warn(
      `[glirastes] ${OVERRIDES_SOURCE}: ignored patches for ids that are not derived `
      + `(any more) and are no complete entries: ${ignored.join(', ')}. Remove them.`,
    );
  }
  if (hiddenNothing.length > 0) {
    console.warn(
      `[glirastes] ${OVERRIDES_SOURCE}: hidden patches for ids or types that are not derived `
      + `(any more) hide nothing: ${hiddenNothing.join(', ')}. If the entry was renamed (an entity type that now follows `
      + 'its declared identity also renames its action ids), it is shown again: move the patch to the new name, or remove it.',
    );
  }
  return parseChatInteractions({ schemaVersion: 1, entities, commands });
}
