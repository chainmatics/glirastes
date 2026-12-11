# Workspace look (opt-in)

For the app-integrated workspace chat (stacked composer card, inline
approvals, activity log, follow-ups, queue, shell chrome), do not copy CSS
from another app. Import the shipped stylesheet and spread the presets:

```tsx
import 'glirastes/react/themes/workspace.css';
import { workspaceChatPreset, workspaceShellPreset, workspaceVoicePreset } from 'glirastes/react';

<VercelAiChat endpoint="/api/chat" {...workspaceChatPreset}
  composer={{ ...workspaceChatPreset.composer, starters }}
  voice={{ enabled: true, adapter, language: 'de-DE', ...workspaceVoicePreset }}>
  <AssistantWorkspace chat={<AiChatPanel />} {...workspaceShellPreset}>{page}</AssistantWorkspace>
</VercelAiChat>
```

`workspaceChatPreset` sets `unstyled`; the stylesheet only matches inside
`[data-unstyled]` roots. The look brings form and behaviour, no brand colour:
every colour is a `--chat-*` variable, and unset the chat is neutral (greys,
near-black accent; near-white in dark). Unset base variables fall back to
shadcn tokens in full colour values first. Usually set only `--chat-accent` and
`--chat-accent-foreground` on `:root` and `.dark`; hover, tint, border and glow
(`--chat-accent-hover`, `--chat-accent-tint`, `--chat-accent-border`, …) are
mixed from the accent with color-mix() and stay overridable one by one, as are
danger, warning, approval (`--chat-approval-*`, `--chat-approve*`), mention,
recording bar, overlay and shadow variables. Never derive the accent text from
the accent or point a variable back at one that reads it. The shell needs no
`classNames` or `renderButton`; keep the app's own only for its own components.
Full variable list and migration: `docs/workspace-chat-theme.md` in the package.

The preset types are `WorkspaceChatPreset` and `WorkspaceShellPreset`.
