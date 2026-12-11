// @vitest-environment jsdom

import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiChatProvider } from '../provider/ai-chat-provider.js';
import { AiChatPanel } from '../components/ai-chat-panel.js';
import { AssistantWorkspace } from '../assistant/assistant-workspace.js';
import { workspaceChatPreset, workspaceShellPreset, workspaceVoicePreset } from '../index.js';
import type { ChatTransport } from '../types.js';

afterEach(cleanup);

const CSS_PATH = 'src/react/themes/workspace.css';
const css = readFileSync(resolve(process.cwd(), CSS_PATH), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
const ROOT_GUARD = ':where([data-unstyled], [data-unstyled] *)';
const DARK = ':is(.dark, [data-theme="dark"])';

interface Rule { selector: string; body: string }

/** Style rules with their declarations, skipping keyframe steps. */
function rules(source: string): Rule[] {
  const out: Rule[] = [];
  const stack: Array<{ kind: 'keyframes' | 'group' | 'rule'; head: string; start: number }> = [];
  let buffer = '';
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '{') {
      const head = buffer.trim();
      buffer = '';
      const kind = head.startsWith('@keyframes') ? 'keyframes' : head.startsWith('@') ? 'group' : 'rule';
      stack.push({ kind, head, start: i + 1 });
    } else if (char === '}') {
      const open = stack.pop();
      if (open?.kind === 'rule' && !stack.some((entry) => entry.kind === 'keyframes')) {
        out.push({ selector: open.head, body: source.slice(open.start, i) });
      }
      buffer = '';
    } else if (char === ';' && stack.at(-1)?.kind === 'rule') {
      buffer = '';
    } else {
      buffer += char;
    }
  }
  return out;
}

function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(' || char === '[') depth++;
    if (char === ')' || char === ']') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  parts.push(current.trim());
  return parts;
}

/** The selector up to its first top-level combinator. */
function firstCompoundOf(selector: string): string {
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i];
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(char)) return selector.slice(0, i);
  }
  return selector;
}

/** Custom properties declared in the token rules, with the names each one reads. */
function tokenGraph(): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const rule of rules(code).filter((r) => r.selector.includes('[data-unstyled]') && !r.selector.includes('data-component'))) {
    for (const match of rule.body.matchAll(/(--[\w-]+)\s*:([^;]*)/g)) {
      const reads = graph.get(match[1]) ?? new Set<string>();
      for (const read of match[2].matchAll(/var\((--[\w-]+)/g)) reads.add(read[1]);
      graph.set(match[1], reads);
    }
  }
  return graph;
}

function transport(): ChatTransport {
  return {
    messages: [],
    status: 'ready',
    error: null,
    sendMessage: vi.fn(async () => {}),
    stop: vi.fn(),
    setMessages: vi.fn(),
    addToolApprovalResponse: vi.fn(async () => {}),
  };
}

describe('workspace theme stylesheet', () => {
  it('only matches inside an unstyled glirastes root', () => {
    const selectors = rules(code).flatMap((rule) => splitList(rule.selector));
    expect(selectors.length).toBeGreaterThan(300);
    // The page column the full-screen assistant hides is outside the chat root.
    const outside = selectors.filter((selector) => !selector.includes('[data-unstyled]'));
    expect(outside).toEqual(['[data-assistant-main][hidden]']);
    for (const selector of selectors) {
      if (selector === '[data-unstyled]' || selector.startsWith('[data-unstyled]:is(') || selector.startsWith(`${DARK} [data-unstyled]`) || outside.includes(selector)) continue;
      const rest = selector.startsWith(`${DARK} `) ? selector.slice(DARK.length + 1) : selector;
      const firstCompound = firstCompoundOf(rest);
      expect(firstCompound, selector).toContain(ROOT_GUARD);
    }
  });

  it('reads each public variable and shadcn token only in the token rules', () => {
    const parts = rules(code).filter((rule) => rule.selector.includes('data-component') || rule.selector.startsWith('['));
    for (const rule of parts) {
      if (!rule.selector.includes('data-component')) continue;
      const reads = [...rule.body.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]);
      const stray = reads.filter((name) => !name.startsWith('--_chat-'));
      expect(stray, rule.selector).toEqual([]);
    }
  });

  it('declares every internal variable it reads', () => {
    const declared = new Set(tokenGraph().keys());
    declared.add('--_chat-aurora-angle');
    const read = new Set([...code.matchAll(/var\((--_chat-[\w-]+)/g)].map((match) => match[1]));
    expect([...read].filter((name) => !declared.has(name))).toEqual([]);
  });

  it('has no cycle between its variables, so accent text never resolves to the accent', () => {
    const graph = tokenGraph();
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (name: string, path: string[]) => {
      if (done.has(name)) return;
      expect(visiting.has(name), [...path, name].join(' -> ')).toBe(false);
      visiting.add(name);
      for (const next of graph.get(name) ?? []) visit(next, [...path, name]);
      visiting.delete(name);
      done.add(name);
    };
    for (const name of graph.keys()) visit(name, []);
    const accentText = graph.get('--_chat-accent-foreground')!;
    expect([...accentText]).not.toContain('--_chat-accent');
    expect([...accentText]).not.toContain('--chat-accent');
  });

  it('falls back from each public variable to the shadcn token and a fixed value, light and dark', () => {
    const token = rules(code).filter((rule) => rule.selector === '[data-unstyled]')[0].body;
    const dark = rules(code).find((rule) => rule.selector.startsWith(`${DARK} [data-unstyled]`))!.body;
    for (const [name, shadcn] of [['accent', 'primary'], ['surface', 'background'], ['text', 'foreground'], ['border', 'border'], ['danger', 'destructive']]) {
      const pattern = new RegExp(`--_chat-${name}: var\\(--chat-${name}, var\\(--${shadcn}, oklch\\(`);
      expect(token).toMatch(pattern);
      expect(dark).toMatch(pattern);
    }
  });

  it('holds no colour value outside the token rules', () => {
    const isToken = (rule: Rule) => rule.selector === '[data-unstyled]' || rule.selector.startsWith(`${DARK} [data-unstyled]`);
    let rest = code;
    for (const rule of rules(code).filter(isToken)) rest = rest.replace(rule.body, '');
    const literal = /(oklch|oklab|lch|lab|rgba?|hsla?|hwb|color-mix|color)\(|#[0-9a-f]{3,8}\b|:[^;{}]*\b(white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|violet)\b/gi;
    expect([...rest.matchAll(literal)].map((match) => match[0])).toEqual([]);
  });

  it('keeps the built-in defaults neutral: grey surfaces and a grey accent', () => {
    const graph = rules(code).filter((rule) => rule.selector === '[data-unstyled]' || rule.selector.startsWith(`${DARK} [data-unstyled]`));
    expect(graph).toHaveLength(2);
    for (const rule of graph) {
      for (const match of rule.body.matchAll(/(--_chat-[\w-]+)\s*:([^;]*)/g)) {
        if (/danger|warning/.test(match[1])) continue;
        for (const color of match[2].matchAll(/oklch\(([\d.]+) ([\d.]+)/g)) expect(Number(color[2]), match[1]).toBe(0);
      }
    }
  });

  it('lets an app set every colour on its own, and documents each public variable', () => {
    const docs = readFileSync(resolve(process.cwd(), 'docs/workspace-chat-theme.md'), 'utf8');
    const header = css.slice(0, css.indexOf('*/'));
    for (const [name, reads] of tokenGraph()) {
      const own = `--chat-${name.slice('--_chat-'.length)}`;
      const derived = /^--_chat-(radius-|ease|aurora)/.test(name);
      if (!derived) expect(reads.has(own), `${name} reads ${own} first`).toBe(true);
    }
    const publicNames = new Set([...code.matchAll(/var\((--chat-[\w-]+)/g)].map((match) => match[1]));
    expect(publicNames.size).toBeGreaterThan(60);
    for (const name of publicNames) {
      expect(header, name).toContain(name.replace(/^--chat-icon-.*/, '--chat-icon-'));
      expect(docs, name).toContain(name.replace(/^--chat-icon-.*/, '--chat-icon-'));
    }
  });

  it('does not change app tokens, pull assets or define global keyframe names', () => {
    expect(code).not.toMatch(/@apply|@import|@tailwind/);
    expect(code).not.toMatch(/(^|[;{\s])--(primary|primary-foreground|background|foreground|border|ring|radius)\s*:/m);
    expect([...code.matchAll(/url\(\s*["']?([^"')]+)/g)].map((match) => match[1]).filter((url) => !url.startsWith('data:image/svg+xml,'))).toEqual([]);
    for (const match of code.matchAll(/@keyframes\s+([\w-]+)/g)) expect(match[1]).toMatch(/^glirastes-ws-/);
    for (const match of code.matchAll(/animation:\s*([\w-]+)/g)) {
      if (match[1] !== 'none') expect(match[1]).toMatch(/^glirastes-ws-/);
    }
  });

  it('is exported as glirastes/react/themes/workspace.css and copied by the build', () => {
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
      exports: Record<string, unknown>;
      scripts: Record<string, string>;
    };
    expect(pkg.exports['./react/themes/workspace.css']).toBe('./dist/react/themes/workspace.css');
    expect(pkg.scripts.build).toContain("copyFileSync('src/react/themes/workspace.css'");
  });
});

describe('workspace presets', () => {
  it('turns the shipped styles off and sets the workspace options', () => {
    expect(workspaceChatPreset).toMatchObject({
      unstyled: true,
      composer: {
        layout: 'stacked',
        toolbar: { start: ['plus'], end: ['mic', 'send'] },
        plusMenu: { items: ['attach', 'trigger:@', 'trigger:/'] },
        hint: true,
        clarificationChips: true,
      },
      suggestions: { enabled: true, count: 3, placement: 'message' },
      queue: { enabled: true },
      toolResults: { mode: 'hidden' },
      messageFooter: true,
      approvalDisplay: { open: 'inline', decided: 'entry' },
    });
    expect(workspaceVoicePreset).toEqual({ recordingBar: { variant: 'composer' } });
    expect(workspaceShellPreset).toEqual({
      modes: ['sidebar', 'floating', 'fullscreen'],
      window: { height: 600, minWidth: 320, minHeight: 320, maxWidth: 960, maxHeight: 1200 },
      minPageWidth: 480,
    });
  });

  it('cannot be changed by one app for another', () => {
    expect(Object.isFrozen(workspaceChatPreset)).toBe(true);
    expect(Object.isFrozen(workspaceChatPreset.composer)).toBe(true);
    expect(Object.isFrozen(workspaceChatPreset.composer.toolbar?.end)).toBe(true);
    expect(Object.isFrozen(workspaceShellPreset.window)).toBe(true);
  });

  it('renders an unstyled chat and shell with the stacked composer', () => {
    const view = render(
      <AiChatProvider transport={transport()} {...workspaceChatPreset}>
        <AssistantWorkspace chat={<AiChatPanel />} {...workspaceShellPreset} defaultMode="sidebar">
          <main>page</main>
        </AssistantWorkspace>
      </AiChatProvider>,
    );
    const panel = view.container.querySelector('[data-component="ai-chat-panel"]');
    expect(panel?.hasAttribute('data-unstyled')).toBe(true);
    const shell = view.container.querySelector('[data-component="assistant-shell"]');
    expect(shell?.hasAttribute('data-unstyled')).toBe(true);
    expect(view.container.querySelector('[data-component="composer-toolbar"][data-layout="stacked"] [data-component="composer-plus-button"]')).not.toBeNull();
  });
});
