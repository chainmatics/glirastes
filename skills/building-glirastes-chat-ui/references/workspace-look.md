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
`[data-unstyled]` roots. Colours come from `--chat-*` variables (`--chat-accent`,
`--chat-accent-foreground`, `--chat-surface`, `--chat-text`, `--chat-border`,
`--chat-radius`, `--chat-font`, `--chat-icon-*`, …); unset ones fall back to
shadcn tokens in full colour values, then to built-in defaults. Set only what
differs, on `:root` and `.dark`. Pass `--chat-accent-foreground` with
`--chat-accent`; never point it back at a token that reads the accent. The
shell needs no `classNames` or `renderButton`; keep the app's own only for
its own components. Full variable list and migration: `docs/workspace-chat-theme.md` in the package.

The preset types are `WorkspaceChatPreset` and `WorkspaceShellPreset`.
