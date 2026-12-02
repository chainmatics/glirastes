import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ChatInteractionsError,
  chatOptionLabel,
  chatText,
  isChatArgumentPath,
  mergeChatInteractions,
  parseChatInteractionOverrides,
  parseChatInteractions,
  type ChatInteractionsData,
} from '../chat-interactions.js';

const data: ChatInteractionsData = {
  schemaVersion: 1,
  entities: [{
    type: 'task',
    label: { de: 'Aufgabe', en: 'Task' },
    search: {
      tool: 'tasks.list', path: '/api/tasks', queryParam: 'search', itemsPath: ['tasks'],
      idField: 'id', labelField: 'title', descriptionField: 'status',
    },
    actions: [
      { id: 'task.tasks.complete', label: { en: 'Complete' }, entityArg: 'id', run: { kind: 'tool', tool: 'tasks.complete' } },
      {
        id: 'task.tasks.assign', label: { en: 'Assign' }, entityArg: 'id',
        args: [{ name: 'assignee', label: 'Person', required: true, entity: 'person' }],
        run: { kind: 'tool', tool: 'tasks.assign' },
      },
    ],
  }],
  commands: [
    { id: 'open.overview', label: { de: 'Übersicht öffnen', en: 'Open Overview' }, run: { kind: 'ui', tool: 'ui.navigate', args: { destination: '/overview' } } },
    {
      id: 'filter.tasks', label: { en: 'Filter Tasks' },
      args: [{ name: 'status', label: 'Status', options: ['done', 'open'] }],
      run: { kind: 'ui', tool: 'ui.filter.tasks' },
    },
  ],
};

function issuesOf(run: () => unknown): ReadonlyArray<string> {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ChatInteractionsError);
    return (error as ChatInteractionsError).issues;
  }
  throw new Error('expected a ChatInteractionsError');
}

describe('chat interaction data', () => {
  it('accepts derived entities, actions and commands unchanged', () => {
    expect(parseChatInteractions(data)).toEqual(data);
  });

  it('reads texts per language with an English fallback', () => {
    expect(chatText({ de: 'Übersicht öffnen', en: 'Open Overview' }, 'de')).toBe('Übersicht öffnen');
    expect(chatText({ en: 'Open Overview' }, 'de')).toBe('Open Overview');
    expect(chatText('Öffnen', 'en')).toBe('Öffnen');
    expect(chatText(undefined)).toBe('');
  });

  it('carries any BCP-47 language and falls back to English, then the first language', () => {
    const label = { de: 'Übersicht öffnen', en: 'Open overview', pl: 'Otwórz przegląd' };
    expect(chatText(label, 'pl-PL')).toBe('Otwórz przegląd');
    expect(chatText(label, 'fr')).toBe('Open overview');
    expect(chatText({ de: 'Übersicht öffnen' }, 'pl')).toBe('Übersicht öffnen');
    const parsed = parseChatInteractions({
      ...data,
      commands: [{ id: 'open.overview', label, run: { kind: 'prompt', prompt: { pl: 'Pokaż przegląd' } } }],
    });
    expect(parsed.commands[0]?.label).toEqual(label);
    expect(() => parseChatInteractions({
      ...data,
      commands: [{ id: 'open.overview', label: { de_DE: 'x' }, run: { kind: 'prompt', prompt: 'x' } }],
    })).toThrow(ChatInteractionsError);
  });

  it.each([
    ['a prototype path', '__proto__.polluted', false],
    ['a constructor segment', 'params.constructor', false],
    ['five segments', 'a.b.c.d.e', false],
    ['a nested path', 'params.taskId', true],
  ])('checks argument paths: %s', (_label, path, valid) => {
    expect(isChatArgumentPath(path)).toBe(valid);
  });

  it('names every violation instead of keeping a partial result', () => {
    const issues = issuesOf(() => parseChatInteractions({
      schemaVersion: 1,
      entities: [{ type: 'Task', label: '', search: { tool: 'tasks.list', path: '//evil.example', queryParam: 'q', itemsPath: [], idField: 'id', labelField: 'title' } }],
      commands: [
        { id: 'open:x', label: 'X', run: { kind: 'tool', tool: 'x' } },
        { id: 'run', label: 'Run', run: { kind: 'shell', tool: 'x' } },
        { id: 'big', label: 'Big', run: { kind: 'tool', tool: 'x', args: { blob: 'x'.repeat(2_100) } } },
        { id: 'dup', label: 'A', run: { kind: 'tool', tool: 'x' } },
        { id: 'dup', label: 'B', run: { kind: 'tool', tool: 'x' } },
        { id: 'extra', label: 'E', run: { kind: 'tool', tool: 'x' }, onRun: 'alert(1)' },
      ],
    }));
    expect(issues).toEqual(expect.arrayContaining([
      expect.stringContaining('$.entities[0].type'),
      expect.stringContaining('$.entities[0].label'),
      expect.stringContaining('$.entities[0].search.path'),
      expect.stringContaining('$.commands[0].id'),
      expect.stringContaining('$.commands[1].run.kind'),
      expect.stringContaining('$.commands[2].run.args'),
      expect.stringContaining('duplicate dup'),
      expect.stringContaining('$.commands[5].onRun: unknown field'),
    ]));
  });

  it('carries display texts for closed-set values and keeps payloads without them valid', () => {
    const role = {
      name: 'role', label: { de: 'Rolle', en: 'Role' }, required: true, options: ['mitarbeiter', 'admin'],
      optionLabels: { mitarbeiter: { de: 'Mitarbeiter', en: 'Member' }, admin: 'Admin' },
    };
    const command = (arg: unknown) => ({ schemaVersion: 1, entities: [], commands: [{ id: 'users.role', label: 'Role', args: [arg], run: { kind: 'tool', tool: 'users.role' } }] });
    expect(parseChatInteractions(command(role)).commands[0]!.args).toEqual([role]);
    const { optionLabels: _labels, ...older } = role;
    expect(parseChatInteractions(command(older)).commands[0]!.args).toEqual([older]);
    expect(issuesOf(() => parseChatInteractions(command({ ...role, optionLabels: { ghost: 'Ghost' } }))))
      .toEqual(['$.commands[0].args[0].optionLabels.ghost: not one of the options']);
    expect(issuesOf(() => parseChatInteractions(command({ name: 'note', label: 'Note', optionLabels: { a: 'A' } }))))
      .toEqual(['$.commands[0].args[0].optionLabels: needs options']);
    expect(issuesOf(() => parseChatInteractions(command({ ...role, optionLabels: { admin: '' } }))))
      .toEqual([expect.stringContaining('$.commands[0].args[0].optionLabels.admin')]);
    expect(issuesOf(() => parseChatInteractions(command({ ...role, optionLabels: ['Admin'] }))))
      .toEqual(['$.commands[0].args[0].optionLabels: an object of texts by option value']);
  });

  it('shows a value by its text, else an identifier as words, else as written', () => {
    const arg = { optionLabels: { mitarbeiter: { de: 'Mitarbeiter', en: 'Member' } } };
    expect(chatOptionLabel(arg, 'mitarbeiter', 'de')).toBe('Mitarbeiter');
    expect(chatOptionLabel(arg, 'mitarbeiter', 'en')).toBe('Member');
    expect(chatOptionLabel({}, 'in_bearbeitung')).toBe('In bearbeitung');
    expect(chatOptionLabel({}, 'teamleiter')).toBe('Teamleiter');
    expect(chatOptionLabel({}, 'inProgress')).toBe('In progress');
    expect(chatOptionLabel({}, 'high-priority')).toBe('High priority');
    expect(chatOptionLabel({}, 'de-DE')).toBe('de-DE');
    expect(chatOptionLabel({}, 'GET')).toBe('GET');
    expect(chatOptionLabel({}, 'Already Nice')).toBe('Already Nice');
    expect(chatOptionLabel(arg, 'toString')).toBe('To string');
  });

  it('refuses more commands than the limit', () => {
    const commands = Array.from({ length: 301 }, (_, index) => ({ id: `c${index}`, label: 'C', run: { kind: 'tool', tool: 'x' } }));
    expect(issuesOf(() => parseChatInteractions({ schemaVersion: 1, entities: [], commands })))
      .toEqual(['$.commands: an array of at most 300 entries']);
  });
});

describe('chat interaction overrides', () => {
  it('relabels, hides and adds entries, and keeps everything else derived', () => {
    const overrides = parseChatInteractionOverrides({
      schemaVersion: 1,
      commands: {
        'open.overview': { label: { de: 'Startseite', en: 'Home' }, keywords: ['start'] },
        'filter.tasks': { hidden: true },
        'standup': { label: 'Stand-up', run: { kind: 'prompt', prompt: { de: 'Fasse meinen Tag zusammen.' } } },
      },
      entities: {
        task: { label: { de: 'Aufgabe', en: 'To-do' }, actions: { 'task.tasks.complete': { hidden: true } } },
        person: {
          label: 'Person',
          search: { tool: 'people.list', path: '/api/people', queryParam: 'q', itemsPath: [], idField: 'id', labelField: 'name' },
        },
      },
    });
    const merged = mergeChatInteractions(data, overrides);
    expect(merged.commands.map((entry) => entry.id)).toEqual(['open.overview', 'standup']);
    expect(merged.commands[0]).toMatchObject({ label: { de: 'Startseite', en: 'Home' }, keywords: ['start'], run: data.commands[0]!.run });
    expect(merged.commands[1]!.run).toEqual({ kind: 'prompt', prompt: { de: 'Fasse meinen Tag zusammen.' } });
    expect(merged.entities.map((entry) => entry.type)).toEqual(['task', 'person']);
    expect(merged.entities[0]!.label).toEqual({ de: 'Aufgabe', en: 'To-do' });
    expect(merged.entities[0]!.actions!.map((entry) => entry.id)).toEqual(['task.tasks.assign']);
  });

  it('keeps destructive actions last when the app adds an action', () => {
    const base: ChatInteractionsData = {
      ...data,
      entities: [{
        ...data.entities[0]!,
        actions: [
          ...data.entities[0]!.actions!,
          { id: 'task.tasks.delete', label: { en: 'Delete' }, entityArg: 'id', destructive: true, run: { kind: 'tool', tool: 'tasks.delete' } },
        ],
      }],
    };
    const merged = mergeChatInteractions(base, parseChatInteractionOverrides({
      schemaVersion: 1,
      entities: { task: { actions: { 'task.open': { label: 'Open', entityArg: 'taskId', run: { kind: 'ui', tool: 'ui.task.open' } } } } },
    }));
    expect(merged.entities[0]!.actions!.map((entry) => entry.id))
      .toEqual(['task.tasks.complete', 'task.tasks.assign', 'task.open', 'task.tasks.delete']);
  });

  it('refuses a destructive flag that is not a boolean', () => {
    expect(issuesOf(() => parseChatInteractionOverrides({
      schemaVersion: 1,
      entities: { task: { actions: { 'task.tasks.complete': { destructive: 'yes' } } } },
    }))).toEqual([expect.stringContaining('destructive')]);
  });

  it('removes the last action of an entity when every action is hidden', () => {
    const merged = mergeChatInteractions(data, parseChatInteractionOverrides({
      schemaVersion: 1,
      entities: { task: { actions: { 'task.tasks.complete': { hidden: true }, 'task.tasks.assign': { hidden: true } } } },
    }));
    expect(merged.entities[0]).not.toHaveProperty('actions');
  });

  it('refuses unknown override fields and a wrong schema version', () => {
    expect(issuesOf(() => parseChatInteractionOverrides({ schemaVersion: 1, commands: { 'open.overview': { color: 'red' } } })))
      .toEqual(['$.commands.open.overview.color: unknown field']);
    expect(issuesOf(() => parseChatInteractionOverrides({ schemaVersion: 2 }))).toEqual(['$.schemaVersion: must be 1']);
  });
});

describe('override patches for ids that are no longer derived', () => {
  afterEach(() => vi.restoreAllMocks());

  const warned = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

  it('ignores a patch whose command id is not in the derived list, and warns once', () => {
    const warn = warned();
    const withoutFilter: ChatInteractionsData = { ...data, commands: data.commands.filter((entry) => entry.id !== 'filter.tasks') };
    const merged = mergeChatInteractions(withoutFilter, parseChatInteractionOverrides({
      schemaVersion: 1,
      commands: {
        'filter.tasks': { label: 'Filter tasks', icon: 'filter' },
        'open.overview': { label: 'Home' },
      },
    }));
    expect(merged.commands.map((entry) => entry.id)).toEqual(['open.overview']);
    expect(merged.commands[0]!.label).toBe('Home');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('commands.filter.tasks');
    expect(String(warn.mock.calls[0]![0])).not.toContain('open.overview');
  });

  it('ignores stale action and entity patches, keeps what is derived, and names every ignored id in one warning', () => {
    const warn = warned();
    const merged = mergeChatInteractions(data, parseChatInteractionOverrides({
      schemaVersion: 1,
      commands: { orphan: { keywords: ['x'] } },
      entities: {
        task: { label: 'To-do', actions: { 'task.tasks.removed': { label: 'Removed' }, 'task.tasks.assign': { label: 'Give' } } },
        project: { label: 'Project', icon: 'folder' },
      },
    }));
    expect(merged.commands).toEqual(data.commands);
    expect(merged.entities.map((entry) => entry.type)).toEqual(['task']);
    expect(merged.entities[0]!.label).toBe('To-do');
    expect(merged.entities[0]!.actions!.map((entry) => [entry.id, entry.label])).toEqual([
      ['task.tasks.complete', { en: 'Complete' }],
      ['task.tasks.assign', 'Give'],
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0]![0]);
    for (const id of ['commands.orphan', 'entities.task.actions.task.tasks.removed', 'entities.project']) {
      expect(message).toContain(id);
    }
  });

  it('keeps complete new entries and stays silent when nothing is stale', () => {
    const warn = warned();
    const merged = mergeChatInteractions(data, parseChatInteractionOverrides({
      schemaVersion: 1,
      commands: { standup: { label: 'Stand-up', run: { kind: 'prompt', prompt: 'Summarize my day.' } }, 'filter.tasks': { hidden: true } },
      entities: {
        person: { label: 'Person', search: { tool: 'people.list', path: '/api/people', queryParam: 'q', itemsPath: [], idField: 'id', labelField: 'name' } },
        task: { actions: { 'task.tasks.reopen': { label: 'Reopen', entityArg: 'id', run: { kind: 'tool', tool: 'tasks.reopen' } } } },
      },
    }));
    expect(merged.commands.map((entry) => entry.id)).toEqual(['open.overview', 'standup']);
    expect(merged.entities.map((entry) => entry.type)).toEqual(['task', 'person']);
    expect(merged.entities[0]!.actions!.map((entry) => entry.id)).toEqual(['task.tasks.complete', 'task.tasks.assign', 'task.tasks.reopen']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('names hidden patches for command ids, entity types and action ids that are not derived in a second warning', () => {
    const warn = warned();
    const merged = mergeChatInteractions(data, parseChatInteractionOverrides({
      schemaVersion: 1,
      commands: { 'gone.command': { hidden: true }, orphan: { keywords: ['x'] } },
      entities: {
        gone: { hidden: true },
        task: { actions: { 'file.files.delete': { hidden: true }, 'task.tasks.complete': { hidden: true } } },
      },
    }));
    // The hidden patches change nothing else; the derived action that is named is hidden.
    expect(merged.commands).toEqual(data.commands);
    expect(merged.entities[0]!.actions!.map((entry) => entry.id)).toEqual(['task.tasks.assign']);
    expect(warn).toHaveBeenCalledTimes(2);
    // Both name the overrides wherever they come from: the file or an object passed in code.
    const source = '[glirastes] chat interaction overrides (.glirastes/chat-interactions.json or the overrides passed in code): ';
    expect(String(warn.mock.calls[0]![0])).toBe(`${source}ignored patches for ids that are not derived `
      + '(any more) and are no complete entries: commands.orphan. Remove them.');
    const hidden = String(warn.mock.calls[1]![0]);
    expect(hidden.startsWith(`${source}hidden patches for ids or types that are not derived (any more) hide nothing: `)).toBe(true);
    for (const id of ['commands.gone.command', 'entities.gone', 'entities.task.actions.file.files.delete']) {
      expect(hidden).toContain(id);
    }
    expect(hidden).not.toContain('task.tasks.complete');
    expect(hidden).toContain('hide nothing');
  });
});
