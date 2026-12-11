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

## Variables

Set them on `:root` and `.dark` (or `[data-theme="dark"]`), or on the shell or
panel element. Each unset variable reads the shadcn token in brackets, then a
built-in default (light and dark).

| Variable | Used for | Fallback |
|---|---|---|
| `--chat-accent` | send button, user message, pills, plan, header icon | `--primary` |
| `--chat-accent-foreground` | text on the accent | `--primary-foreground` |
| `--chat-surface` | panel and composer background | `--background` |
| `--chat-surface-muted` | history column, code, quiet areas | `--muted` |
| `--chat-card` | composer card, raised blocks | `--card` |
| `--chat-popover`, `--chat-popover-foreground` | menus and lists | `--popover`, `--popover-foreground` |
| `--chat-text` | body text | `--foreground` |
| `--chat-text-muted` | secondary text, idle icons | `--muted-foreground` |
| `--chat-text-subtle` | hints | 75 % muted text on the surface |
| `--chat-border` | lines | `--border` |
| `--chat-input` | composer and field outlines | `--input` |
| `--chat-ring` | focus outline | `--ring` |
| `--chat-danger` | errors, destructive actions | `--destructive` |
| `--chat-warning` | warnings | `--warning` |
| `--chat-highlight`, `--chat-highlight-foreground` | selected rows, hovered entries | `--accent`, `--accent-foreground` |
| `--chat-secondary`, `--chat-secondary-foreground` | secondary buttons | `--secondary`, `--secondary-foreground` |
| `--chat-hover` | hover wash | 5 % of the text colour |
| `--chat-mention-command`, `--chat-mention-entity` | `/` and `@` pills | the accent, teal |
| `--chat-radius` | base radius; sm −4 px, md −2 px, lg = base, xl +4 px | `--radius` |
| `--chat-font` | font family | inherited from the page |
| `--chat-font-mono` | code | `--font-mono` |
| `--chat-icon-plus`, `-send`, `-stop`, `-paperclip`, `-copy`, `-check`, `-chevron` | composer and message icons | SDK glyphs |

The `--_chat-*` variables are internal.

Rules for the values:

- Use full colour values (`oklch(…)`, hex, `rgb(…)`). shadcn tokens in
  Tailwind v3 form are HSL triplets (`222 47% 11%`) and are not colours: set
  the `--chat-*` variables in such an app.
- Set `--chat-accent-foreground` together with `--chat-accent`. Do not point it
  at a token that reads the accent (`--primary-foreground` mapped to the
  accent text): the two would resolve in a circle and both become invalid.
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
3. Map the app's colours to `--chat-*` only where the shadcn fallback does not
   fit (accent, accent text, radius, icons).
4. Delete the copied chat rules: approval cards, composer, plan, activity log,
   pills, history, shell chrome, `.assistant-shell`, `.panel-resize-handle`,
   `.assistant-window-handle`, `.assistant-active` and the `--chat-icon-*` block.
5. Delete shell `classNames` and the `renderButton` / `renderModeMenu` that only
   reproduced this look.
6. Check light and dark in the browser: sidebar, window, full screen, an
   approval, the composer with focus.
