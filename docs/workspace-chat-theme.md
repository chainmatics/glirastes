# Workspace chat theme

A second, opt-in look for the React chat: the chat as part of an app
workspace. It has a stacked composer card, inline approval cards, an activity
log with plan, pills, follow-ups under the answer, a message queue, a chat list
in full screen and the assistant shell chrome (header, rail, layout menu,
bubble, window handles). The default `glirastes/react/styles.css` and the
`theme` presets do not change.

## Use it

```tsx
import 'glirastes/react/themes/workspace.css';
import {
  AiChatPanel, AssistantWorkspace,
  workspaceChatPreset, workspaceShellPreset, workspaceVoicePreset,
} from 'glirastes/react';
import { VercelAiChat } from 'glirastes/react/vercel';

<VercelAiChat endpoint="/api/chat" {...workspaceChatPreset}>
  <AssistantWorkspace chat={<AiChatPanel />} {...workspaceShellPreset}>
    {page}
  </AssistantWorkspace>
</VercelAiChat>
```

| Export | Holds |
|---|---|
| `glirastes/react/themes/workspace.css` | the stylesheet |
| `workspaceChatPreset` | `unstyled: true`; `composer` (`layout: 'stacked'`, toolbar `plus` / `mic`, `send`, `+` menu `attach`, `trigger:@`, `trigger:/`, `hint`, `clarificationChips`); `suggestions` (3, under the answer); `queue`; `toolResults: { mode: 'hidden' }`; `messageFooter`; `approvalDisplay: { open: 'inline', decided: 'entry' }` |
| `workspaceVoicePreset` | `recordingBar: { variant: 'composer' }`, spread into the app's `voice` |
| `workspaceShellPreset` | `modes` sidebar, window, full screen; `window` 600 px high, 320–960 × 320–1200 px; `minPageWidth: 480` |

Change one option after the spread. Spread the nested object to change one
field of it:

```tsx
<VercelAiChat endpoint="/api/chat" {...workspaceChatPreset}
  composer={{ ...workspaceChatPreset.composer, starters: ['Show open tasks'] }}
  voice={{ enabled: true, adapter, language: 'de-DE', ...workspaceVoicePreset }} />
```

The presets are frozen. `triggers` (labels and icons of `@` and `/`), `markdown`
(for example `remark-gfm` for tables), `attachments`, `session` and
`chatInteractions` stay app settings. The plain textarea composer (no
`chatInteractions`) and the rich `@` / `/` editor both get the card.

## Scope

Every rule only matches at or inside an element with `data-unstyled`: the
chat panel, assistant shell, bubble, toggle, queue, confirm dialog and
recording bar set it when the provider is `unstyled`. A styled chat and the
rest of the page are not touched. One rule is outside: `[data-assistant-main][hidden]`
keeps the page column hidden in full screen when an app class sets `display`.
Keyframes are named `glirastes-ws-*`. The sheet sets no app token
(`--primary`, `--background`, …) and loads no remote asset.

## Colours

The theme brings form, spacing, structure and behaviour. It brings no brand
colour. Every colour comes from a `--chat-*` variable; no rule in the sheet
holds a colour of its own. Unset, the look is neutral: greys and a near-black
accent in light mode, greys and a near-white accent in dark mode.

One accent is enough for most apps:

```css
:root { --chat-accent: oklch(0.55 0.21 25); --chat-accent-foreground: #fff; }
.dark { --chat-accent: oklch(0.7 0.17 25); --chat-accent-foreground: oklch(0.2 0 0); }
```

Hover, tint, border and glow colours are mixed from the accent with
`color-mix()`. Each mixed colour is a variable too: set one to change only it.

## Variables

Set them on `:root` and `.dark` (or `[data-theme="dark"]`), or on an ancestor
of the chat. A base variable reads the shadcn token in brackets when it is
unset, then a neutral built-in default (one for light, one for dark).

### Base colours

| Variable | Used for | Fallback |
|---|---|---|
| `--chat-accent` | send button, user message, pills, plan, header icon | `--primary` |
| `--chat-accent-foreground` | text and icons on the accent | `--primary-foreground` |
| `--chat-surface` | panel and composer background | `--background` |
| `--chat-surface-muted` | history column, rails, quiet areas | `--muted` |
| `--chat-card` | composer card, raised blocks | `--card` |
| `--chat-popover`, `--chat-popover-foreground` | menus and lists | `--popover`, `--popover-foreground` |
| `--chat-text` | body text | `--foreground` |
| `--chat-text-muted` | secondary text, idle icons | `--muted-foreground` |
| `--chat-border` | lines | `--border` |
| `--chat-input` | composer and field outlines | `--input` |
| `--chat-ring` | focus colour | `--ring`, then the accent |
| `--chat-danger`, `--chat-danger-foreground` | errors, destructive actions, text on them | `--destructive`, `--destructive-foreground` |
| `--chat-warning`, `--chat-warning-foreground` | approvals and notices, text on the approve button | `--warning`, `--warning-foreground` |
| `--chat-highlight`, `--chat-highlight-foreground` | selected rows, hovered entries | `--accent`, `--accent-foreground` |
| `--chat-secondary`, `--chat-secondary-foreground` | secondary buttons | `--secondary`, `--secondary-foreground` |
| `--chat-shadow-color` | all shadows and the overlay | black |
| `--chat-mention-command` | `/` pills | the accent |
| `--chat-mention-entity` | `@` pills | `--chat-text-muted` |

### Derived colours

Each one is mixed from a base colour when it is unset.

| Variable | Used for | Default |
|---|---|---|
| `--chat-accent-hover` | hovered send, stop and queue buttons, bubble | accent 85 % into the surface |
| `--chat-accent-tint-subtle` | banners, pipeline header | accent 5 % |
| `--chat-accent-tint` | assistant message, chips, active row, typing | accent 10 % |
| `--chat-accent-tint-strong` | hovered chips, recording mic, aurora | accent 15 % |
| `--chat-accent-border` | accent outlines | accent 20 % |
| `--chat-accent-border-strong` | stronger accent outlines, follow-up hover | accent 40 % |
| `--chat-accent-muted` | accent text, typing dots, done steps | accent 65 % |
| `--chat-accent-glow` | glow of the running activity log | accent 60 % |
| `--chat-shimmer` | moving highlight on running labels | the accent |
| `--chat-on-accent-tint`, `--chat-on-accent-border` | pills in the user message | accent foreground 20 % / 30 % |
| `--chat-text-subtle` | hints, placeholders | muted text 75 % into the surface |
| `--chat-hover` | hover wash of ghost buttons and rows | text 5 % (dark 6 %) |
| `--chat-hover-strong` | hover of small icon buttons | text 10 % |
| `--chat-code-background` | inline code | text 8 % |
| `--chat-surface-translucent` | queue, history column, activity log | muted surface 50 % |
| `--chat-focus-border`, `--chat-focus-ring` | focused composer and fields | ring 60 % / 15 % |
| `--chat-danger-tint`, `--chat-danger-border` | error banner, delete hover, cancel | danger 10 % / 30 % |
| `--chat-mention-command-tint`, `--chat-mention-command-border` | `/` pills | command 12 % / 30 % |
| `--chat-mention-entity-tint`, `--chat-mention-entity-border` | `@` pills | entity 12 % / 30 % |
| `--chat-approval-background` | approval card, reminder, notice, pending step | warning 8 % into the surface |
| `--chat-approval-tint` | card header and action row, reject hover | warning 10 % |
| `--chat-approval-border` | approval outlines | warning 35 % |
| `--chat-approval-text` | approval text | warning 45 % into the text |
| `--chat-approval-text-muted` | labels, reject button | warning 55 % into muted text |
| `--chat-approve`, `--chat-approve-foreground` | approve button and its text | the warning colours |
| `--chat-approve-hover` | hovered approve button | approve 85 % into the text |
| `--chat-recording-background`, `--chat-recording-border` | recording bar | surface, border |
| `--chat-recording-wave` | waveform and dots | muted text |
| `--chat-media-control`, `--chat-media-control-foreground` | round button on an attachment preview | dark grey 70 %, white |
| `--chat-overlay` | backdrop of dialogs and the history drawer | shadow colour 40 % |
| `--chat-shadow-sm`, `--chat-shadow-md`, `--chat-shadow-lg` | complete `box-shadow` values | shadow colour, stronger in dark |

### Shape, type and icons

| Variable | Used for | Fallback |
|---|---|---|
| `--chat-radius` | base radius; sm −4 px, md −2 px, lg = base, xl +4 px | `--radius` |
| `--chat-font` | font family | inherited from the page |
| `--chat-font-mono` | code | `--font-mono` |
| `--chat-mention-hint` | key hint under the `@` / `/` list: a CSS string, or `none` to hide it | `"↑↓ navigate · → actions · Tab select · Esc close"` |
| `--chat-icon-plus`, `-send`, `-stop`, `-paperclip`, `-copy`, `-check`, `-chevron` | composer and message icons | SDK glyphs |

The `--_chat-*` variables are internal.

Rules for the values:

- Use full colour values (`oklch(…)`, hex, `rgb(…)`). shadcn tokens in
  Tailwind v3 form are HSL triplets (`222 47% 11%`) and are not colours: set
  the `--chat-*` variables in such an app.
- Set `--chat-accent-foreground` together with `--chat-accent`. The sheet
  never derives it from the accent. Do not point it at a token that reads the
  accent (for example `--primary-foreground` mapped to the accent text): the
  two would resolve in a circle, both become invalid, and the text takes the
  colour of its background.
- Translate the key hint with a quoted string, for example
  `:root { --chat-mention-hint: "↑↓ navigieren · Tab auswählen · Esc schließen"; }`.
- Set a derived variable to a colour, not to a variable that reads it back.
- An icon variable is a `url()` of an image whose alpha is the glyph, for
  example an SVG data URL with `stroke='black'`. The chat paints it in the
  current text colour, so an app uses its own icon set (lucide, Hugeicons)
  without an icon dependency in the SDK:

  ```css
  :root { --chat-icon-send: url("data:image/svg+xml,…"); }
  ```

## Shell

The stylesheet draws the shell by its data attributes: `[data-element="header"]`,
the `[data-action]` buttons, the rail, the layout menu, `[data-component="assistant-bubble"]`
and `[data-component="assistant-toggle"]`. `AssistantWorkspace` needs no
`classNames`, `renderButton` or `renderModeMenu`. An app that passes its own
buttons or menu (for example shadcn `Button`) keeps them; those take the app's
look.

## Move an app that copied the look

1. Upgrade glirastes.
2. Add `import 'glirastes/react/themes/workspace.css'` and spread the presets.
3. Set the app's colours: `--chat-accent` and `--chat-accent-foreground` (if
   the shadcn `--primary` pair does not fit), and only the other `--chat-*`
   variables that should differ from the neutral look (for example the
   approval colours, radius, icons).
4. Delete the copied chat rules: approval cards, composer, plan, activity log,
   pills, history, shell chrome, `.assistant-shell`, `.panel-resize-handle`,
   `.assistant-window-handle`, `.assistant-active` and the `--chat-icon-*` block.
5. Delete shell `classNames` and the `renderButton` / `renderModeMenu` that only
   reproduced this look.
6. Check light and dark in the browser: sidebar, window, full screen, an
   approval, the composer with focus.
