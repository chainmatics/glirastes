// ============================================================================
// glirastes/react
//
// React components, hooks, and provider for AI chat UI.
// Styling-neutral: uses className props and data-* attributes.
// ============================================================================

// Types
export type {
  // Messages
  ChatMessage,
  MessagePart,
  TextPart,
  FilePart,
  ToolInvocationPart,
  ToolResultPart,
  // Truncation
  TruncationInfo,
  PipelineStepUsage,
  PipelineStepReport,
  PipelineStatus,
  PipelineState,
  // Mentions
  MentionResult,
  MentionData,
  MentionConfig,
  MentionSerializationConfig,
  // Completion providers
  ChatCompletionProvider,
  CompletionItem,
  CompletionItemAction,
  CompletionPermissionContext,
  CommandArgumentsFormProps,
  CompletionSearchRequest,
  CompletionSelectKind,
  CompletionSelectContext,
  OpenCompletionOptions,
  ChatTriggerDefinition,
  UiToolCommandSource,
  // Attachments
  ChatAttachment,
  ChatAttachmentOptions,
  ChatAttachmentInputProps,
  AttachmentTrayProps,
  AttachmentButtonProps,
  // Session
  SessionConfig,
  SessionSummary,
  WireChatMessage,
  // Theme
  ChatTheme,
  ChatThemePreset,
  ChatThemeOverride,
  ChatThemeColors,
  ChatLocale,
  ChatMarkdownOptions,
  // Size
  ChatSize,
  ChatSizePreset,
  // Suggestions
  SuggestionsConfig,
  // Tool labels
  ToolLabelConfig,
  ToolResultDisplayMode,
  ToolResultDisplayConfig,
  // Message layout
  ActivityLogConfig,
  MessageFooterConfig,
  // Message queue
  QueuedMessage,
  ChatQueueConfig,
  ChatQueueStorage,
  ChatQueueChangeEvent,
  ChatQueueChangeReason,
  ChatQueuePauseTrigger,
  ChatQueueState,
  ChatQueueApi,
  ChatQueueProps,
  ChatSubmitResult,
  ChatSubmitOutcome,
  ChatSubmitRejection,
  ChatSubmitRejectionReason,
  ActivityLogDetails,
  TurnNoticeProps,
  TurnNoticeStatus,
  TurnOutcome,
  TurnOutcomeReason,
  TurnOutcomeStatus,
  TurnEndInfo,
  OnTurnEnd,
  MessagePartNodes,
  MessageParts,
  MessagePartsProps,
  MessagePartEntry,
  MessagePartKind,
  ToolPartApproval,
  ApprovalDecision,
  ApprovalOutcome,
  ApprovalEntryProps,
  ApprovalDisplayConfig,
  VoiceInputConfig,
  VoicePushToTalkConfig,
  // Mention chips
  Mention,
  MentionChipProps,
  MentionChipListProps,
  // Styling
  ChatClassNames,
  ChatComponents,
  // Callbacks
  OnBeforeSend,
  OnToolResult,
  OnUiActionOutcome,
  UiActionOutcomeEvent,
  ApprovalDescriptionFn,
  ApprovalDescriptionContext,
  PipelineMessageTranslator,
  StepSummaryFormatter,
  // Provider
  AiChatProviderConfig,
  UiActionHandoffOptions,
  ChatViewsOptions,
  // Hook returns
  UseAiChatReturn,
  PendingApproval,
  ApprovalSubject,
  ApprovalPreviewItem,
  UseApprovalsReturn,
  UseMentionsReturn,
  UseSuggestionsReturn,
  // Component props
  AiChatPanelProps,
  MessageListProps,
  MessageBubbleProps,
  ChatInputProps,
  MentionInputProps,
  UseChatComposerInputOptions,
  ChatComposerInput,
  ChatComposerInputControls,
  ComposerConfig,
  ComposerDraft,
  ComposerDraftStorage,
  ChatStarter,
  ComposerPlusMenuConfig,
  ComposerToolbarBuiltin,
  ComposerToolbarItem,
  ComposerToolbarProps,
  RichMentionInputHandle,
  RichMentionInputProps,
  RichMentionInputComponents,
  MentionDropdownItemProps,
  ChatWindowHeaderRenderProps,
  ChatWindowProps,
  ApprovalCardProps,
  BulkApprovalCardProps,
  PipelineTimelineProps,
  SuggestionChipProps,
  SuggestionBarProps,
  AiTriggerButtonProps,
  ToolResultBlockProps,
  ClarificationCardProps,
  ClarificationOption,
  ClarificationRequest,
  ClarificationTarget,
  MarkdownProps,
  // Transport
  ChatTransport,
  ChatTransportConfig,
  ChatTransportDataPart,
  ChatTransportDataHandler,
  ChatTransportApprovalResponse,
} from './types.js';

export type {
  UseDeepgramTranscriptionOptions,
  UseDeepgramTranscriptionReturn,
  VoiceInputButtonProps,
  RecordingBarProps,
} from './types.js';

// Provider
export { AiChatProvider, type AiChatProviderProps } from './provider/ai-chat-provider.js';
export { deChatLocale } from './locale-de.js';

// Context (for advanced use cases)
export { useChatContext } from './provider/chat-context.js';
export type { ChatContextValue } from './provider/chat-context.js';

// Hooks
export { useAiChat } from './hooks/use-ai-chat.js';
export { useApprovals } from './hooks/use-approvals.js';
export { useMentions } from './hooks/use-mentions.js';
export { useChatComposerInput } from './hooks/use-chat-composer-input.js';
export { useSuggestions } from './hooks/use-suggestions.js';
export { useDeepgramTranscription } from './hooks/use-deepgram-transcription.js';
export { useStt, type UseSttOptions, type UseSttReturn } from './stt/use-stt.js';
export {
  SttSessionController,
  type SttProviderAdapter,
  type SttProviderConnection,
  type SttProviderEvents,
  type SttSessionPhase,
  type SttSessionSnapshot,
} from './stt/controller.js';
export {
  RecordedSttAdapter,
  encodeWav,
  type RecordedSttAdapterOptions,
} from './stt/recorded.js';
export {
  DeepgramSttAdapter,
  DEFAULT_AUDIO_WORKLET_URL,
  createDeepgramSegmentParser,
  type DeepgramSttAdapterOptions,
} from './stt/deepgram.js';
export {
  AudioWorkletLoadError,
  AUDIO_WORKLET_UNAVAILABLE,
  isAudioWorkletLoadError,
} from './stt/worklet-error.js';
export { useDragResizePanel } from './hooks/use-drag-resize-panel.js';
export type {
  UseDragResizePanelOptions,
  UseDragResizePanelReturn,
  ResizeEdge,
} from './hooks/use-drag-resize-panel.js';
export { useDraggablePosition } from './hooks/use-draggable-position.js';
export { useKeyboardShortcut } from './hooks/use-keyboard-shortcut.js';
export {
  useFloatingPanel,
  type FloatingRect,
  type FloatingResizeEdge,
  type UseFloatingPanelOptions,
  type UseFloatingPanelReturn,
} from './hooks/use-floating-panel.js';
export {
  DEFAULT_CHAT_SHORTCUTS,
  formatShortcut,
  matchesShortcut,
  resolveChatShortcuts,
  useChatShortcuts,
  type ChatShortcutAction,
  type ChatShortcutMap,
  type UseChatShortcutsOptions,
} from './hooks/use-chat-shortcuts.js';
export {
  DEFAULT_PUSH_TO_TALK_HOTKEY,
  usePushToTalkHotkey,
} from './hooks/use-push-to-talk-hotkey.js';
export type { UseKeyboardShortcutOptions } from './hooks/use-keyboard-shortcut.js';
export type {
  UseDraggablePositionOptions,
  UseDraggablePositionReturn,
} from './hooks/use-draggable-position.js';

// Components
export {
  AssistantLayoutProvider,
  useAssistantLayout,
  parseAssistantLayout,
  defaultAssistantLayout,
  clampAssistantWidth,
  DEFAULT_ASSISTANT_LAYOUT_KEY,
  DEFAULT_ASSISTANT_LAYOUT_LIMITS,
  type AssistantLayout,
  type AssistantLayoutLimits,
  type AssistantLayoutMode,
  type AssistantLayoutProviderProps,
  type AssistantLayoutState,
} from './assistant/assistant-layout.js';
export {
  AssistantShell,
  AssistantToggle,
  DEFAULT_ASSISTANT_SHELL_ICONS,
  DEFAULT_ASSISTANT_SHELL_LABELS,
  DE_ASSISTANT_SHELL_LABELS,
  type AssistantShellAction,
  type AssistantHistoryPaneProps,
  type AssistantModeMenuEntry,
  type AssistantModeMenuRenderProps,
  type AssistantShellButtonProps,
  type AssistantShellClassNames,
  type AssistantShellIcons,
  type AssistantShellLabels,
  type AssistantShellProps,
  type AssistantShellWindowOptions,
} from './assistant/assistant-shell.js';
export {
  assistantShortcutList,
  DEFAULT_ASSISTANT_SHORTCUT_LABELS,
  DE_ASSISTANT_SHORTCUT_LABELS,
  type AssistantShortcutEntry,
  type AssistantShortcutLabels,
  type AssistantShortcutListOptions,
} from './assistant/assistant-shortcut-list.js';
export { AssistantWorkspace, type AssistantWorkspaceProps } from './assistant/assistant-workspace.js';
export {
  workspaceChatPreset,
  workspaceShellPreset,
  workspaceVoicePreset,
  type WorkspaceChatPreset,
  type WorkspaceShellPreset,
} from './workspace-preset.js';
export { AiChatPanel } from './components/ai-chat-panel.js';
export { FloatingChatUI, type FloatingChatUIProps } from './components/floating-chat-ui.js';
export { MessageList } from './components/message-list.js';
export { MessageBubble, useMessageParts } from './components/message-bubble.js';
export { preloadMarkdown } from './markdown-module.js';
export { useTurnOutcome, useTurnOutcomes } from './hooks/use-turn-outcome.js';
export { ChatInput } from './components/chat-input.js';
export { ChatQueue, useChatQueue } from './components/chat-queue.js';
export { MentionInput } from './components/mention-input.js';
export { ComposerHint, type ComposerHintProps } from './components/composer-hint.js';
export { ChatStarters, type ChatStartersProps } from './components/chat-starters.js';
export { ClarificationChips, type ClarificationChipsProps } from './components/clarification-chips.js';
export { RichMentionInput } from './components/rich-mention-input.js';
export { ChatWindow } from './components/chat-window.js';
export { ApprovalCard } from './components/approval-card.js';
export { ApprovalEntry, approvalOutcomeText } from './components/approval-entry.js';
export { BulkApprovalCard } from './components/bulk-approval-card.js';
export { PipelineTimeline } from './components/pipeline-timeline.js';
export { ActivityLog, TurnNotice, type ActivityLogProps } from './components/activity-log.js';
export { PlanChecklist, type PlanChecklistProps } from './components/plan-checklist.js';
export { SuggestionChip } from './components/suggestion-chip.js';
export { SuggestionBar } from './components/suggestion-bar.js';
export { MentionChip, MentionChipList } from './components/mention-chip.js';
export { VoiceInputButton } from './components/voice-input-button.js';
export { RecordingBar } from './components/recording-bar.js';
export { AiTriggerButton } from './components/ai-trigger-button.js';
export {
  SessionSwitcher,
  DEFAULT_SESSION_SWITCHER_ICONS,
  useSessionLock,
  type SessionLockState,
  type SessionSwitcherIcons,
  type SessionSwitcherProps,
} from './components/session-switcher.js';
export { ClarificationCard } from './components/clarification-card.js';
export { AttachmentTray, AttachmentButton } from './components/attachments.js';

// Tool result renderers
export {
  createToolResultRendererRegistry,
  defineToolResultRenderer,
  type AnyToolResultRenderer,
  type ResolvedToolResultRenderer,
  type ToolResultRenderer,
  type ToolResultRendererProps,
  type ToolResultRendererRegistry,
} from './tool-renderers/registry.js';

// Chat views
export {
  bindChatComponent,
  createChatViewRegistry,
  type ChatComponentBinding,
  type ChatComponentProps,
  type ChatViewDispatch,
  type ChatViewRegistry,
  type ResolvedChatComponent,
} from './chat-views/registry.js';
export { starterChatBindings } from './chat-views/starter-bindings.js';
export { ChatView, type ChatViewProps, type ChatViewTexts } from './chat-views/chat-view.js';

// Completion providers
export {
  createCompletionSearch,
  type CompletionLimits,
  type CompletionSearch,
  type CompletionSearchOptions,
} from './completions/completion-search.js';
export { createUiToolCommandProvider } from './completions/ui-tool-command-provider.js';
export { CommandArgumentsForm } from './components/command-arguments-form.js';

// Declarative chat interactions: `@` entities and `/` commands
export {
  defineChatCommand,
  defineChatEntity,
  entitiesFromData,
  type ChatCommandDefinition,
  type ChatEntityAction,
  type ChatEntityCard,
  type ChatEntityDefinition,
  type ChatEntityItem,
  type ChatEntitySearchContext,
  type DerivedEntityOptions,
} from './interactions/definitions.js';
export {
  createChatInteractionRegistry,
  type ChatInteractionRegistry,
  type ChatInteractionsConfig,
  type ChatInteractionTexts,
  type ChatMentionContext,
  type ChatSendPlan,
  type PendingChatCommand,
} from './interactions/registry.js';
export { useMentionContext } from './interactions/use-mention-context.js';
// View context: what the page shows, sent with a new message
export { useViewContext } from './hooks/use-view-context.js';
// Programmatic composer ("Chat about this") and entity chips in answers
export {
  useChatComposer,
  useOptionalChatComposer,
  useChatComposerTarget,
  entityMention,
  commandMention,
  type ChatAboutOptions,
  type ChatComposer,
  type ChatComposerEntity,
  type ChatComposerOperation,
} from './composer/chat-composer.js';
export {
  collectKnownEntities,
  entityNavigationHref,
  splitEntityText,
  type ChatEntityLinksConfig,
  type ChatEntityMatcher,
  type ChatEntityReference,
  type ChatEntityTextSegment,
} from './entity-links/entity-links.js';
export {
  EntityLinkChip,
  EntityText,
  MentionMarkers,
  markdownWithMentionMarkers,
  useChatEntityLinks,
  type ChatEntityLinks,
} from './entity-links/entity-links-react.js';
export {
  useChatInteractionsData,
  type UseChatInteractionsDataOptions,
} from './interactions/use-chat-interactions-data.js';
export {
  formatChatCommandMessage,
  parseChatCommandMessage,
  stripChatCommandMarkers,
  type ChatCommandInvocation,
} from '../contracts/chat-command.js';
export {
  chatOptionLabel,
  chatText,
  mergeChatInteractions,
  parseChatInteractionOverrides,
  parseChatInteractions,
  type ChatCommandData,
  type ChatCommandRun,
  type ChatEntityActionData,
  type ChatEntityAliases,
  type ChatEntityData,
  type ChatInteractionArg,
  type ChatInteractionOverrides,
  type ChatInteractionsData,
  type ChatLocaleCode,
  type ChatText,
  type ChatToolRun,
} from '../contracts/chat-interactions.js';

// Bridges
export {
  createRestSessionBridge,
  type RestSessionBridgeOptions,
  type HeadersResolver,
} from './bridges/rest-session-bridge.js';

// Theme helpers
export { getThemeVars, CHAT_THEME_PRESETS, DEFAULT_THEME_PRESET } from './themes.js';

// Utilities
export { mergePipelineSteps } from './utils/merge-pipeline-steps.js';
export {
  readActivitySteps,
  readLatestPlan,
  type ActivityStep,
  type ActivityStepStatus,
  type ActivityDetailSource,
} from './utils/activity.js';
export { stepFailureText, type StepFailure, type StepFailureCode } from './utils/step-failure.js';
export type { PlanItem, PlanItemStatus } from '../contracts/plan.js';
export { sanitizeStoredMessages } from './utils/sanitize-stored-messages.js';
export { createLocalSessionStore, clearLocalSessionStore, type LocalSessionStoreOptions } from './utils/local-session-store.js';
export {
  createIndexedDbAttachmentStore,
  createMemoryAttachmentStore,
  type AttachmentBlobStore,
  type StoredAttachment,
} from './utils/attachment-blob-store.js';
export { getChatAttachment, chatAttachmentFormData } from './utils/chat-attachment-registry.js';
export {
  createLocalMemoryStore,
  type BrowserMemoryStore,
  type LocalMemoryStoreOptions,
} from './utils/local-memory-store.js';
export type { MemoryEntry } from '../contracts/memory.js';
export {
  stripContextBlocks,
  parseMentionSegments,
  serializeMentionsForSend,
  inferMentionPrefix,
  normalizeMentionSlug,
} from './utils/mention-markup.js';
export {
  createToolResultHandler,
  type ToolResultHandlerConfig,
} from './utils/create-tool-result-handler.js';
export {
  createApprovalDescriptionGenerator,
  type ApprovalDescriptionConfig,
} from './utils/create-approval-description.js';
export {
  findOpenClarification,
  readClarificationPart,
  type ClarificationPart,
} from './utils/clarification.js';
export {
  formatClarificationAnswer,
  stripClarificationMarkers,
} from '../contracts/clarification.js';

// UI action bus + hooks (client action dispatch)
export * from './ui.js';

// Pre-styled template (Tailwind wrappers around the unstyled components)
export * from './template.js';
