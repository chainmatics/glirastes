import type { AssistantWorkspaceProps } from './assistant/assistant-workspace.js';
import type {
  AiChatProviderConfig,
  ApprovalDisplayConfig,
  ChatQueueConfig,
  ComposerConfig,
  SuggestionsConfig,
  ToolResultDisplayConfig,
  VoiceInputConfig,
} from './types.js';

/** The chat options of the workspace look. */
export interface WorkspaceChatPreset {
  /** Always `true`: `glirastes/react/themes/workspace.css` draws the chat. */
  readonly unstyled: true;
  readonly composer: Readonly<ComposerConfig>;
  readonly suggestions: Readonly<SuggestionsConfig>;
  readonly queue: Readonly<ChatQueueConfig>;
  readonly toolResults: Readonly<ToolResultDisplayConfig>;
  readonly messageFooter: true;
  readonly approvalDisplay: Readonly<ApprovalDisplayConfig>;
}

/**
 * Chat options of the workspace look, for `AiChatProvider` or `VercelAiChat`,
 * together with `import 'glirastes/react/themes/workspace.css'`:
 *
 *   <AiChatProvider transport={transport} {...workspaceChatPreset}
 *     composer={{ ...workspaceChatPreset.composer, starters }}>
 *
 * A stacked composer (text above a toolbar with `+` on the left, mic and send
 * on the right), a `+` menu with attach, `@` and `/`, the key hint,
 * clarification chips, three follow-ups under an answer, a queue for
 * messages sent during a turn, tool results hidden behind the activity log,
 * approvals inline and decided ones as a line in the conversation, and a
 * footer under each answer. A prop given after the spread replaces that
 * option; spread the nested object to change one field of it.
 */
export const workspaceChatPreset: WorkspaceChatPreset = Object.freeze({
  unstyled: true,
  composer: Object.freeze({
    layout: 'stacked',
    toolbar: Object.freeze({ start: Object.freeze(['plus']), end: Object.freeze(['mic', 'send']) }),
    plusMenu: Object.freeze({ items: Object.freeze(['attach', 'trigger:@', 'trigger:/']) }),
    hint: true,
    clarificationChips: true,
  }),
  suggestions: Object.freeze({ enabled: true, count: 3, placement: 'message' }),
  queue: Object.freeze({ enabled: true }),
  toolResults: Object.freeze({ mode: 'hidden' }),
  messageFooter: true,
  approvalDisplay: Object.freeze({ open: 'inline', decided: 'entry' }),
} satisfies WorkspaceChatPreset & Partial<AiChatProviderConfig>);

/**
 * Voice option of the workspace look: the live words show in the editor and
 * a compact waveform sits next to the mic. Spread it into the app's own
 * voice config, which keeps the adapter and language:
 *
 *   voice={{ enabled: true, adapter, language: 'de-DE', ...workspaceVoicePreset }}
 */
export const workspaceVoicePreset: Readonly<Pick<VoiceInputConfig, 'recordingBar'>> = Object.freeze({
  recordingBar: Object.freeze({ variant: 'composer' }),
});

/** The `AssistantWorkspace` / `AssistantShell` options of the workspace look. */
export type WorkspaceShellPreset = Readonly<Pick<AssistantWorkspaceProps, 'modes' | 'window' | 'minPageWidth'>>;

/**
 * Layouts and window limits of the workspace look: docked on the right, as a
 * window or full screen; the window opens 600 px high and stays between
 * 320 × 320 and 960 × 1200 px. The stylesheet draws header, buttons, rail,
 * layout menu and bubble by their data attributes, so no `classNames` are
 * needed:
 *
 *   <AssistantWorkspace chat={<AiChatPanel />} {...workspaceShellPreset}>
 */
export const workspaceShellPreset: WorkspaceShellPreset = Object.freeze({
  modes: Object.freeze(['sidebar', 'floating', 'fullscreen'] as const),
  window: Object.freeze({ height: 600, minWidth: 320, minHeight: 320, maxWidth: 960, maxHeight: 1200 }),
  minPageWidth: 480,
});
