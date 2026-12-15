import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CreateWebWorkerMLCEngine,
  deleteModelAllInfoInCache,
  hasModelInCache,
  type WebWorkerMLCEngine,
} from '@mlc-ai/web-llm';
import { isValidGgufFile, Wllama } from '@wllama/wllama';
import wllamaWasmUrl from '@wllama/wllama/esm/wasm/wllama.wasm?url';
import {
  RiArrowUpLine,
  RiAttachment2,
  RiBookOpenLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiErrorWarningLine,
  RiFileCopyLine,
  RiFileTextLine,
  RiFileUploadLine,
  RiHardDrive2Line,
  RiMore2Fill,
  RiRestartLine,
  RiRobot2Line,
  RiShareLine,
  RiShutDownLine,
  RiSparkling2Line,
  RiStopFill,
  RiUser3Line,
} from '@remixicon/react';
import {
  Camera,
  ChevronDown,
  Flame,
  HardDrive,
  Mic,
  Play,
  Server,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useSwipe } from '@/shared/hooks/useSwipe';
import { useAppSettings } from '@/app/AppSettingsContext';
import {
  addKnowledgeDocument,
  db,
  getThreadMessages,
  saveThreadMessages,
  type ChatCitation,
  type DownloadMeta,
  type KnowledgeDoc,
} from '@/services/db/database';
import {
  ALL_SUPPORTED_DOCUMENT_ACCEPT,
  chunkText,
  readUploadedFileAsText,
} from '@/services/media/documentParser';
import {
  ACTIVATE_LOCAL_SERVER_EVENT,
  streamLocalServerChat,
  type LocalChatStreamStats,
} from '@/services/ai/localServerClient';
import {
  findCachedDolphinInVault,
  isFolderVaultSupported,
  linkModelVaultFolder,
  reconnectModelVaultFolder,
  scanVaultInventory,
  type VaultInventory,
} from '@/services/ai/modelVault';
import {
  assessModelForDevice,
  CHAT_MODELS,
  DOLPHIN_MODELS,
  isChatModelKey,
  isDolphinModelKey,
  resolveWebLLMModelId,
  RESPONSE_LENGTH_TOKENS,
  type ActiveEngineBackend,
  type ChatModelKey,
  type DeviceCapabilities,
  type DolphinModelKey,
  type EnginePreference,
  type ModelSourceMode,
} from '@/services/ai/models';
import { fromWebLLMReport, type ProgressSnapshot } from '@/services/ai/progress';
import {
  clearPartialDownloads,
  deleteCachedGguf,
  listPartialDownloads,
  loadRemoteGgufWithResume,
  RESUMABLE_CHANNEL_NAME,
  resumableEventToSnapshot,
  type ResumableProgressEvent,
} from '@/services/ai/resumableFetch';
import {
  containsDevanagari,
  speakText,
  startNativeVoiceRecognition,
  stopSpeaking,
  transliterateDevanagariToUrdu,
  VOICE_LANGUAGES,
  type VoiceLanguageCode,
} from '@/services/media/voice';
import { computeContextBudget, trimMessagesToContext } from '@/core/runtime/contextBudget';
import { routeDeterministicIntent } from '@/core/runtime/intentRouter';
import type { ExecutionTaskStep } from '@/core/schemas';
import { ContextBudgetCard } from '@/components/application/enterprise/ContextBudgetCard';
import { ExecutionTimeline } from '@/components/application/enterprise/ExecutionTimeline';
import { Accordion, AccordionItem } from '@/components/base/accordion/accordion';
import {
  Dropdown,
  DropdownDivider,
  DropdownGroup,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from '@/components/base/dropdown/dropdown';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { Spinner } from '@/components/base/spinner/spinner';
import {
  AgentThinking,
  type AgentThinkingVariant,
} from '@/components/application/agent-thinking/agent-thinking';
import { cx } from '@/utils/cx';
import { BottomSheet } from '@/shared/ui/bottom-sheet';
import { Chip } from '@/shared/ui/boardui/chip';
import { ComposerLoader } from '@/shared/ui/composer-loader';
import { FormattedMessage } from '@/shared/ui/FormattedMessage';
import { ProgressPanel } from '@/shared/ui/progress-panel';
import { toast } from '@/shared/ui/boardui/toast';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
}

interface TinyChatProps {
  capabilities: DeviceCapabilities | null;
  activeThreadId: string;
  activeThreadTitle: string;
  ragContext: string | null;
  knowledgeDocCount: number;
  onClearRagContext: () => void;
  onThreadsUpdated: () => void;
  onKnowledgeUpdated?: () => void;
  onOpenKnowledgeBase?: () => void;
  onNewChat: () => void;
  onEngineStatusChange?: (status: {
    ready: boolean;
    backend: ActiveEngineBackend | null;
    label: string;
    /** True only while a WebLLM model is loaded and inferring on GPU. */
    gpuInferenceActive?: boolean;
  }) => void;
}

interface AttachedTextFile {
  name: string;
  sizeBytes: number;
  text: string;
  savedToKb?: boolean;
}

const STARTER_CARDS = [
  {
    title: 'Categorize an expense',
    prompt:
      'Categorize this expense for accounting: "$185 Bluetooth barcode scanner for warehouse receiving"',
  },
  {
    title: 'Summarize an invoice',
    prompt:
      'Summarize this overdue invoice in 3 bullet points: INV-402 ($1,240 due 14 days ago) for Thermal Label Printers.',
  },
  {
    title: 'Draft supplier email',
    prompt:
      'Write a short, polite restock email to a supplier ordering 50 Thermal Fleece Work Gloves.',
  },
];

const FRIENDLY_TAGS: Record<ChatModelKey, { shortName: string }> = {
  'smollm2-135m': { shortName: 'Fast & Light' },
  'smollm2-360m': { shortName: 'Balanced' },
  'qwen2.5-0.5b': { shortName: 'Smartest' },
};

export default function ChatStudio({
  capabilities,
  activeThreadId,
  activeThreadTitle,
  ragContext,
  knowledgeDocCount,
  onClearRagContext,
  onThreadsUpdated,
  onKnowledgeUpdated,
  onOpenKnowledgeBase,
  onNewChat,
  onEngineStatusChange,
}: TinyChatProps) {
  const { settings, updateSettings } = useAppSettings();
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const voiceStopRef = useRef<(() => void) | null>(null);
  const cameraAttachRef = useRef<HTMLInputElement | null>(null);
  const localServerAbortRef = useRef<AbortController | null>(null);
  const streamRafRef = useRef<number | null>(null);

  const [modelMode, setModelMode] = useState<ModelSourceMode>(() => {
    const saved = localStorage.getItem('browser_ai_chat_model_mode') as ModelSourceMode | null;
    if (
      saved &&
      (saved in CHAT_MODELS || saved in DOLPHIN_MODELS || saved === 'local-server')
    ) {
      return saved;
    }
    return 'smollm2-135m';
  });
  const [enginePreference, setEnginePreference] = useState<EnginePreference>(() => {
    const saved = localStorage.getItem('browser_ai_engine_pref');
    return saved === 'webgpu' || saved === 'wasm' || saved === 'auto' ? saved : 'auto';
  });
  const [activeBackend, setActiveBackend] = useState<ActiveEngineBackend | null>(null);
  const [thinkingVariant, setThinkingVariant] = useState<AgentThinkingVariant>(() => {
    const saved = localStorage.getItem('browser_ai_thinking_variant');
    return saved === 'wave' || saved === 'spin' || saved === 'stars' || saved === 'infinity'
      ? saved
      : 'infinity';
  });
  const [temperature, setTemperature] = useState(() => {
    const saved = Number.parseFloat(localStorage.getItem('browser_ai_temperature') || '');
    return Number.isFinite(saved) ? saved : 0.7;
  });
  const [isCachedInWebLLM, setIsCachedInWebLLM] = useState(false);
  const [cachedGgufUrls, setCachedGgufUrls] = useState<string[]>([]);
  const [vault, setVault] = useState<VaultInventory | null>(null);
  const [hideIncognitoNotice, setHideIncognitoNotice] = useState(false);
  const [kbDocs, setKbDocs] = useState<KnowledgeDoc[]>([]);
  const [selectedSources, setSelectedSources] = useState<KnowledgeDoc[]>([]);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [mentionFilter, setMentionFilter] = useState<string | null>(null);
  const [showControlsSheet, setShowControlsSheet] = useState(false);
  const [showContextModal, setShowContextModal] = useState(false);
  const [showComposerDropdown, setShowComposerDropdown] = useState(false);

  const sourcePickerSwipe = useSwipe({
    disabled: mentionFilter === null && !showSourcePicker,
    threshold: 38,
    onSwipeDown: () => {
      setMentionFilter(null);
      setShowSourcePicker(false);
    },
  });
  const [partialDownloads, setPartialDownloads] = useState<DownloadMeta[]>([]);

  const [ggufFiles, setGgufFiles] = useState<File[]>([]);
  const [ggufLoadedName, setGgufLoadedName] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<AttachedTextFile[]>([]);
  const [useKnowledgeBase, setUseKnowledgeBase] = useState(
    () => localStorage.getItem('browser_ai_use_kb') !== 'false'
  );

  useEffect(() => {
    localStorage.setItem('browser_ai_use_kb', String(useKnowledgeBase));
  }, [useKnowledgeBase]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState(() => {
    try {
      return sessionStorage.getItem('browser_ai_chat_prompt_draft') || '';
    } catch {
      return '';
    }
  });
  const [status, setStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadProgress, setLoadProgress] = useState<ProgressSnapshot | null>(null);
  const [runtimeStats, setRuntimeStats] = useState('');
  const [executionSteps, setExecutionSteps] = useState<ExecutionTaskStep[]>([]);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [sharedTranscript, setSharedTranscript] = useState(false);

  const webllmEngineRef = useRef<WebWorkerMLCEngine | null>(null);
  const webllmWorkerRef = useRef<Worker | null>(null);
  const wasmWorkerRef = useRef<Worker | null>(null);
  const wllamaRef = useRef<Wllama | null>(null);
  const ggufAbortRef = useRef<AbortController | null>(null);
  const remoteDownloadAbortRef = useRef<AbortController | null>(null);
  const ggufInputRef = useRef<HTMLInputElement | null>(null);
  const attachFileInputRef = useRef<HTMLInputElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  // Track IME composition explicitly: some browsers/keyboards (notably a few
  // Android IMEs and older WebViews) keep `nativeEvent.isComposing` stuck
  // true after composition ends, which would swallow every Enter-to-send.
  const isComposingRef = useRef(false);

  const loadedModeRef = useRef<string | null>(null);
  const loadedBackendRef = useRef<ActiveEngineBackend | null>(null);
  const teardownQueueRef = useRef<Promise<void>>(Promise.resolve());
  const loadSessionIdRef = useRef(0);
  const isLoadingModelRef = useRef(false);
  const inferStartedAtRef = useRef<number>(0);
  const activeThreadIdRef = useRef(activeThreadId);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const markInferStepDone = useCallback((durationMs?: number, failedDetail?: string) => {
    setExecutionSteps((prev) =>
      prev.map((s) =>
        s.id === 'infer'
          ? {
              ...s,
              status: failedDetail ? ('error' as const) : ('done' as const),
              detail: failedDetail ?? s.detail,
              durationMs:
                durationMs ??
                (inferStartedAtRef.current
                  ? Math.round(performance.now() - inferStartedAtRef.current)
                  : undefined),
            }
          : s
      )
    );
  }, []);

  const refreshPartialDownloads = useCallback(async () => {
    const [items, inv] = await Promise.all([
      listPartialDownloads(),
      scanVaultInventory(capabilities?.shaderF16 ?? true),
    ]);
    setPartialDownloads(items);
    setCachedGgufUrls(inv.cachedGgufUrls);
    setVault(inv);
  }, [capabilities?.shaderF16]);

  useEffect(() => {
    if (!showComposerDropdown && !showSourcePicker && mentionFilter === null) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (composerMenuRef.current?.contains(target)) return;
      // The model/source sheets are fixed overlays rendered OUTSIDE
      // composerMenuRef. Presses inside them must reach their buttons —
      // closing on mousedown here killed the click before selection ran,
      // which is why bottom-drawer picks appeared ignored.
      const inSheet = (e.target as HTMLElement | null)?.closest?.(
        '[data-composer-sheet="true"]'
      );
      if (inSheet) return;
      setShowComposerDropdown(false);
      setShowSourcePicker(false);
      setMentionFilter(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowComposerDropdown(false);
        setShowSourcePicker(false);
        setMentionFilter(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showComposerDropdown, showSourcePicker, mentionFilter]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [prompt]);

  useEffect(() => {
    isLoadingModelRef.current = isLoadingModel;
    if (!isLoadingModel) {
      void refreshPartialDownloads();
    }
  }, [isLoadingModel, refreshPartialDownloads]);

  useEffect(() => {
    void refreshPartialDownloads();
    if (typeof BroadcastChannel === 'undefined') return;

    const channel = new BroadcastChannel(RESUMABLE_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<ResumableProgressEvent | { type: 'cleared' }>) => {
      const payload = event.data;
      if (!payload) return;
      if ('type' in payload && payload.type === 'cleared') {
        setPartialDownloads([]);
        return;
      }
      if (isLoadingModelRef.current && 'url' in payload) {
        const snap = resumableEventToSnapshot(payload);
        setLoadProgress(snap);
        setStatus(snap.phaseLabel);
      }
    };
    return () => {
      channel.close();
    };
  }, [refreshPartialDownloads]);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
    let cancelled = false;
    void (async () => {
      const stored = await getThreadMessages(activeThreadId);
      if (!cancelled) {
        setMessages(
          stored.map((m) => ({
            role: m.role,
            content: m.content,
            citations: m.citations,
          }))
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeThreadId]);

  useEffect(() => {
    void db.knowledgeDocs
      .orderBy('createdAt')
      .reverse()
      .toArray()
      .then((docs) => {
        setKbDocs(docs);
        setSelectedSources((prev) =>
          prev.filter((sel) => docs.some((d) => d.id === sel.id))
        );
      })
      .catch(() => {});
  }, [knowledgeDocCount]);

  useEffect(() => {
    const hasSaved = Boolean(localStorage.getItem('browser_ai_chat_model_mode'));
    if (capabilities && !hasSaved && !loadedModeRef.current && modelMode !== 'local-gguf') {
      setModelMode(capabilities.recommendedModel);
    }
  }, [capabilities]);

  useEffect(() => {
    if (modelMode !== 'local-gguf') {
      localStorage.setItem('browser_ai_chat_model_mode', modelMode);
    }
  }, [modelMode]);

  useEffect(() => {
    localStorage.setItem('browser_ai_engine_pref', enginePreference);
  }, [enginePreference]);

  useEffect(() => {
    localStorage.setItem('browser_ai_thinking_variant', thinkingVariant);
  }, [thinkingVariant]);

  useEffect(() => {
    localStorage.setItem('browser_ai_temperature', String(temperature));
  }, [temperature]);

  useEffect(() => {
    try {
      sessionStorage.setItem('browser_ai_chat_prompt_draft', prompt);
    } catch {
      // Ignore storage errors
    }
  }, [prompt]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: isGenerating ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, isLoadingModel, isGenerating]);

  useEffect(() => {
    const label =
      modelMode === 'local-gguf'
        ? ggufLoadedName ?? 'Local .gguf'
        : modelMode === 'local-server'
          ? settings.localServer.modelName || 'Live API'
          : isDolphinModelKey(modelMode)
            ? DOLPHIN_MODELS[modelMode].shortLabel
            : CHAT_MODELS[modelMode].label;
    onEngineStatusChange?.({
      ready: isReady,
      backend: activeBackend,
      label,
      // State 6 of the GPU report: true ONLY when WebLLM actually loaded.
      gpuInferenceActive: isReady && activeBackend === 'webgpu-webllm',
    });
  }, [
    activeBackend,
    ggufLoadedName,
    isReady,
    modelMode,
    onEngineStatusChange,
    settings.localServer.modelName,
  ]);

  const checkCacheStatus = useCallback(
    async (mode: ModelSourceMode) => {
      if (!isChatModelKey(mode)) {
        setIsCachedInWebLLM(false);
        return;
      }
      const shaderF16 = capabilities?.shaderF16 ?? true;
      const webllmId = resolveWebLLMModelId(mode, shaderF16);
      try {
        setIsCachedInWebLLM(await hasModelInCache(webllmId));
      } catch {
        setIsCachedInWebLLM(false);
      }
    },
    [capabilities?.shaderF16]
  );

  useEffect(() => {
    void checkCacheStatus(modelMode);
  }, [modelMode, checkCacheStatus]);

  const persistMessages = useCallback(
    async (threadId: string, nextMsgs: ChatMessage[]) => {
      await saveThreadMessages(threadId, nextMsgs);
      onThreadsUpdated();
    },
    [onThreadsUpdated]
  );

  const teardownEngines = useCallback(() => {
    loadSessionIdRef.current += 1;

    // Detach active handles synchronously BEFORE any async await so concurrent
    // teardowns can never dispose a newly created worker/wllama instance.
    const localSrvAbort = localServerAbortRef.current;
    localServerAbortRef.current = null;
    localSrvAbort?.abort();

    const remoteAbort = remoteDownloadAbortRef.current;
    remoteDownloadAbortRef.current = null;
    remoteAbort?.abort();

    const ggufAbort = ggufAbortRef.current;
    ggufAbortRef.current = null;
    ggufAbort?.abort();

    const engine = webllmEngineRef.current;
    webllmEngineRef.current = null;

    const webllmWorker = webllmWorkerRef.current;
    webllmWorkerRef.current = null;

    const wasmWorker = wasmWorkerRef.current;
    wasmWorkerRef.current = null;

    const wl = wllamaRef.current;
    wllamaRef.current = null;

    loadedModeRef.current = null;
    loadedBackendRef.current = null;
    setGgufLoadedName(null);
    setIsReady(false);
    setIsGenerating(false);
    setActiveBackend(null);

    const runCleanup = async () => {
      if (engine) {
        await engine.unload().catch(() => {});
      }
      if (webllmWorker) {
        webllmWorker.terminate();
      }
      if (wasmWorker) {
        try {
          wasmWorker.postMessage({ type: 'unload' });
        } catch {
          // Ignore if worker already closed
        }
        window.setTimeout(() => wasmWorker.terminate(), 120);
      }
      if (wl) {
        await wl.exit().catch(() => {});
      }
    };

    const next = teardownQueueRef.current.then(runCleanup, runCleanup);
    teardownQueueRef.current = next;
    return next;
  }, []);

  const handleUnloadModel = useCallback(async () => {
    await teardownEngines();
    setGgufFiles([]);
    setLoadProgress(null);
    setRuntimeStats('');
    setErrorMsg(null);
    setStatus('Model unloaded from memory (RAM/VRAM & worker heaps freed).');
    toast.success('Model unloaded from memory', {
      description: 'Worker WASM/GPU allocations and file references have been released.',
    });
    window.dispatchEvent(
      new CustomEvent('localmind:notify', {
        detail: {
          category: 'system',
          status: 'neutral',
          title: 'Model Unloaded from RAM/VRAM',
          description: 'Active worker pipelines terminated and heavy file blobs freed.',
        },
      })
    );
  }, [teardownEngines]);

  const handleCancelLoading = useCallback(async () => {
    await teardownEngines();
    setIsLoadingModel(false);
    setLoadProgress(null);
    setErrorMsg(null);
    const partial = await listPartialDownloads();
    setPartialDownloads(partial);
    const savedMB = partial.reduce((sum, p) => sum + p.loadedBytes, 0) / (1024 * 1024);
    setStatus(
      savedMB > 0
        ? `Download paused — ${savedMB.toFixed(1)} MB saved. Tap Resume anytime.`
        : 'Model loading stopped.'
    );
  }, [teardownEngines]);

  useEffect(() => {
    return () => {
      voiceStopRef.current?.();
      stopSpeaking();
      void teardownEngines();
    };
  }, [teardownEngines]);

  const handleToggleVoice = () => {
    if (isListeningVoice) {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      setIsListeningVoice(false);
      return;
    }

    setIsListeningVoice(true);
    setStatus(
      settings.voiceLang.startsWith('ur')
        ? 'Listening in Urdu (اردو بولیں)...'
        : `Listening (${settings.voiceLang})...`
    );

    voiceStopRef.current = startNativeVoiceRecognition({
      lang: settings.voiceLang,
      onInterim: (interim) => {
        const cleanInterim =
          settings.voiceLang.startsWith('ur') && containsDevanagari(interim)
            ? transliterateDevanagariToUrdu(interim)
            : interim;
        setStatus(`Hearing: ${cleanInterim}`);
      },
      onFinal: (spoken) => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
        const normalized =
          settings.voiceLang.startsWith('ur') && containsDevanagari(spoken)
            ? transliterateDevanagariToUrdu(spoken)
            : spoken;
        setStatus(
          settings.voiceLang.startsWith('ur')
            ? `Captured Urdu (${settings.voiceLang}): ${normalized}`
            : `Captured voice (${settings.voiceLang})`
        );
        setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${normalized}` : normalized));
      },
      onError: (msg) => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
        toast.error('Voice Input', { description: msg });
      },
      onEnd: () => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
      },
    });
  };

  const loadWasmEngine = useCallback(
    async (modelKey: ChatModelKey) => {
      const spec = CHAT_MODELS[modelKey];
      const worker = new Worker(new URL('../../workers/wasmChatWorker.ts', import.meta.url), {
        type: 'module',
      });
      wasmWorkerRef.current = worker;

      await new Promise<void>((resolve, reject) => {
        let settled = false;

        worker.onmessage = (e: MessageEvent) => {
          const { type, payload } = e.data;
          if (type === 'status') {
            setStatus(String(payload));
            setLoadProgress((prev) =>
              prev
                ? { ...prev, phaseLabel: String(payload) }
                : { percent: 4, remainingPercent: 96, phaseLabel: String(payload) }
            );
          } else if (type === 'progress') {
            const snap = payload as ProgressSnapshot;
            setLoadProgress(snap);
            if (snap?.phaseLabel) setStatus(snap.phaseLabel);
          } else if (type === 'ready') {
            loadedModeRef.current = modelKey;
            loadedBackendRef.current = 'wasm-transformers';
            setActiveBackend('wasm-transformers');
            setIsReady(true);
            setLoadProgress({
              percent: 100,
              remainingPercent: 0,
              phaseLabel: `${spec.label} ready`,
            });
            setStatus(`${spec.label} ready (CPU Mode).`);
            if (!settled) {
              settled = true;
              resolve();
            }
          } else if (type === 'token') {
            const updatedText = String(payload?.text ?? '');
            setMessages((prev) => {
              const next = [...prev];
              if (next.length > 0 && next[next.length - 1].role === 'assistant') {
                next[next.length - 1] = { ...next[next.length - 1], content: updatedText };
              }
              return next;
            });
          } else if (type === 'done') {
            const finalText = String(payload?.text ?? '');
            setMessages((prev) => {
              const next = [...prev];
              if (next.length > 0 && next[next.length - 1].role === 'assistant') {
                next[next.length - 1] = {
                  ...next[next.length - 1],
                  content: finalText || 'Done.',
                };
              }
              void persistMessages(activeThreadIdRef.current, next);
              return next;
            });
            markInferStepDone();
            if (payload?.stats) setRuntimeStats(String(payload.stats));
            setIsGenerating(false);
            if (settings.autoSpeakReplies && finalText) {
              speakText(finalText, settings.voiceLang, {
                rate: settings.ttsRate,
                voiceUri: settings.ttsVoiceUri || undefined,
                onNotice: (m) => toast.info(m),
              });
            }
          } else if (type === 'error') {
            const msg = String(payload);
            setIsGenerating(false);
            markInferStepDone(undefined, msg);
            if (!settled) {
              settled = true;
              reject(new Error(msg));
            } else {
              setMessages((prev) =>
                prev.length > 0 && prev[prev.length - 1].role === 'assistant' && !prev[prev.length - 1].content.trim()
                  ? prev.slice(0, -1)
                  : prev
              );
              setErrorMsg(msg);
            }
          }
        };

        worker.postMessage({
          type: 'load',
          payload: { modelId: spec.onnxId, dtype: spec.onnxDtype },
        });
      });
    },
    [markInferStepDone, persistMessages, settings.autoSpeakReplies, settings.ttsRate, settings.ttsVoiceUri, settings.voiceLang]
  );

  const loadWebLLMEngine = useCallback(
    async (modelKey: ChatModelKey) => {
      const shaderF16 = capabilities?.shaderF16 ?? true;
      const webllmModelId = resolveWebLLMModelId(modelKey, shaderF16);

      const worker = new Worker(new URL('../../workers/llmWorker.ts', import.meta.url), {
        type: 'module',
      });
      webllmWorkerRef.current = worker;

      let progressSeen = false;
      let timedOut = false;
      const timeoutPromise = new Promise<never>((_, reject) => {
        const timer = window.setInterval(() => {
          if (progressSeen) {
            window.clearInterval(timer);
            return;
          }
        }, 1000);
        window.setTimeout(() => {
          window.clearInterval(timer);
          if (!progressSeen) {
            timedOut = true;
            worker.terminate();
            reject(new Error('WebGPU model initialization timed out — switching to CPU mode.'));
          }
        }, 25000);
      });

      const engine = await Promise.race([
        CreateWebWorkerMLCEngine(worker, webllmModelId, {
          initProgressCallback: (report) => {
            if (timedOut) return;
            progressSeen = true;
            const snap = fromWebLLMReport(report);
            setLoadProgress(snap);
            setStatus(snap.phaseLabel);
          },
        }),
        timeoutPromise,
      ]);

      webllmEngineRef.current = engine;
      loadedModeRef.current = modelKey;
      loadedBackendRef.current = 'webgpu-webllm';
      setActiveBackend('webgpu-webllm');
      setIsReady(true);
      setLoadProgress({
        percent: 100,
        remainingPercent: 0,
        phaseLabel: `${CHAT_MODELS[modelKey].label} ready`,
      });
      setStatus(`${CHAT_MODELS[modelKey].label} ready (GPU accelerated).`);
      await checkCacheStatus(modelKey);
    },
    [capabilities?.shaderF16, checkCacheStatus]
  );

  const loadLocalGgufFiles = useCallback(
    async (
      files: File[],
      targetMode: ModelSourceMode = 'local-gguf',
      skipTeardown = false
    ): Promise<ActiveEngineBackend | null> => {
      if (files.length === 0) {
        setErrorMsg('Please choose a .gguf file from your computer first.');
        return null;
      }

      setIsLoadingModel(true);
      setErrorMsg(null);
      setLoadProgress({
        percent: 10,
        remainingPercent: 90,
        phaseLabel: `Validating ${files[0].name}...`,
      });
      setRuntimeStats('');
      if (!skipTeardown) {
        await teardownEngines();
      }
      const mySessionId = loadSessionIdRef.current;
      const wllamaLogs: string[] = [];

      try {
        setStatus(`Validating ${files[0].name}...`);
        const headerBytes = await files[0].slice(0, 4).text();
        if (loadSessionIdRef.current !== mySessionId) return null;
        if (!isValidGgufFile(files[0].name) || headerBytes !== 'GGUF') {
          throw new Error(`"${files[0].name}" does not look like a valid .gguf model file.`);
        }

        const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
        const totalMBNum = totalBytes / (1024 * 1024);
        const totalMB = totalMBNum.toFixed(0);
        setStatus(`Initializing ${files[0].name} (${totalMB} MB) in WebAssembly...`);
        setLoadProgress({
          percent: 82,
          remainingPercent: 18,
          loadedMB: totalMBNum,
          totalMB: totalMBNum,
          remainingMB: 0,
          phaseLabel: `Mounting ${files[0].name} into WebAssembly RAM...`,
        });

        const logger = {
          debug: () => {},
          log: () => {},
          warn: (...args: unknown[]) => {
            wllamaLogs.push(args.map(String).join(' '));
          },
          error: (...args: unknown[]) => {
            wllamaLogs.push(args.map(String).join(' '));
          },
        };

        const bootWllama = async (gpuLayers: number, ctxSize: number): Promise<Wllama | null> => {
          const instance = new Wllama(
            { default: wllamaWasmUrl },
            { suppressNativeLog: false, logger, allowOffline: true }
          );
          wllamaRef.current = instance;

          const safeThreads = capabilities?.recommendedCpuThreads ?? (self.crossOriginIsolated ? 4 : 1);

          try {
            await instance.loadModel(files, {
              n_ctx: ctxSize,
              n_parallel: 1,
              n_threads: safeThreads,
              n_gpu_layers: gpuLayers,
              token_embd_on_gpu: gpuLayers > 0,
            });
            if (loadSessionIdRef.current !== mySessionId) {
              await instance.exit().catch(() => {});
              return null;
            }
            if (!instance.isModelLoaded()) {
              throw new Error('Model initialized but exited unexpectedly.');
            }
            return instance;
          } catch (attemptErr) {
            if (wllamaRef.current === instance) {
              wllamaRef.current = null;
            }
            await instance.exit().catch(() => {});
            throw attemptErr;
          }
        };

        // Prefer stable CPU WebAssembly unless GPU Only is explicitly chosen;
        // if GPU WebGPU/Dawn aborts or unloads mid-init, retry cleanly in CPU WASM.
        const preferGpuGuff = enginePreference === 'webgpu';
        let activeWllama: Wllama | null = null;
        try {
          activeWllama = await bootWllama(preferGpuGuff ? 999 : 0, settings.cpuContextSize);
        } catch (firstErr) {
          if (loadSessionIdRef.current !== mySessionId) return null;
          if (preferGpuGuff) {
            setStatus('WebGPU GGUF init failed — falling back to CPU WebAssembly...');
            activeWllama = await bootWllama(0, 1536);
          } else {
            // If 2048 ctx OOM'd on a tighter low-end tab, retry once with 1024 ctx
            const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
            if (msg.includes('unloaded') || msg.toLowerCase().includes('memory')) {
              setStatus('Retrying with lower memory budget (1024 ctx)...');
              activeWllama = await bootWllama(0, 1024);
            } else {
              throw firstErr;
            }
          }
        }

        if (!activeWllama || loadSessionIdRef.current !== mySessionId) {
          return null;
        }

        wllamaRef.current = activeWllama;
        loadedModeRef.current = targetMode;
        loadedBackendRef.current = 'wllama-gguf';
        setActiveBackend('wllama-gguf');
        setGgufLoadedName(files[0].name);
        setIsReady(true);
        setLoadProgress({
          percent: 100,
          remainingPercent: 0,
          loadedMB: totalMBNum,
          totalMB: totalMBNum,
          remainingMB: 0,
          phaseLabel: `${files[0].name} ready`,
        });
        setStatus(`Ready: ${files[0].name} (${totalMB} MB)`);
        return 'wllama-gguf';
      } catch (err) {
        if (loadSessionIdRef.current !== mySessionId) return null;
        await teardownEngines();
        const detail = err instanceof Error ? err.message : String(err);
        const lastLog = wllamaLogs[wllamaLogs.length - 1];
        setErrorMsg(
          lastLog && !detail.includes(lastLog)
            ? `Could not load GGUF: ${detail} (${lastLog})`
            : `Could not load GGUF: ${detail}`
        );
        return null;
      } finally {
        if (loadSessionIdRef.current === mySessionId) {
          setIsLoadingModel(false);
        }
      }
    },
    [capabilities?.cpuCores, enginePreference, teardownEngines]
  );

  const loadDolphinModel = useCallback(
    async (key: DolphinModelKey): Promise<ActiveEngineBackend | null> => {
      const spec = DOLPHIN_MODELS[key];
      setIsLoadingModel(true);
      setErrorMsg(null);
      setRuntimeStats('');
      setLoadProgress({
        percent: 2,
        remainingPercent: 98,
        totalMB: spec.approxMB,
        remainingMB: spec.approxMB,
        phaseLabel: `Connecting to download ${spec.label}...`,
      });
      await teardownEngines();
      const mySessionId = loadSessionIdRef.current;

      const controller = new AbortController();
      remoteDownloadAbortRef.current = controller;

      try {
        setStatus(`Downloading ${spec.shortLabel} (${spec.approxDownloadLabel})...`);
        const file = await loadRemoteGgufWithResume(spec.url, spec.fileName, {
          signal: controller.signal,
          onProgress: (snap) => {
            if (loadSessionIdRef.current === mySessionId) {
              setLoadProgress(snap);
              setStatus(snap.phaseLabel);
            }
          },
        });
        if (loadSessionIdRef.current !== mySessionId) return null;
        remoteDownloadAbortRef.current = null;
        await refreshPartialDownloads();
        return await loadLocalGgufFiles([file], key, true);
      } catch (err) {
        remoteDownloadAbortRef.current = null;
        if ((err as Error)?.name === 'AbortError' || loadSessionIdRef.current !== mySessionId) {
          return null;
        }
        setErrorMsg(`Could not download ${spec.label}: ${err instanceof Error ? err.message : String(err)}`);
        setIsLoadingModel(false);
        return null;
      }
    },
    [loadLocalGgufFiles, refreshPartialDownloads, teardownEngines]
  );

  const ensureModelLoaded = useCallback(
    async (
      mode: ModelSourceMode,
      preference: EnginePreference
    ): Promise<ActiveEngineBackend | null> => {
      if (mode === 'local-gguf') {
        if (
          loadedModeRef.current === 'local-gguf' &&
          loadedBackendRef.current === 'wllama-gguf' &&
          wllamaRef.current &&
          wllamaRef.current.isModelLoaded()
        ) {
          return 'wllama-gguf';
        }
        return loadLocalGgufFiles(ggufFiles, 'local-gguf');
      }

      if (
        loadedModeRef.current === mode &&
        loadedBackendRef.current &&
        (loadedBackendRef.current !== 'wllama-gguf' ||
          (wllamaRef.current !== null && wllamaRef.current.isModelLoaded()))
      ) {
        return loadedBackendRef.current;
      }

      if (isDolphinModelKey(mode)) {
        return loadDolphinModel(mode);
      }

      if (mode === 'local-server') {
        await teardownEngines();
        if (!settings.localServer.enabled) {
          setErrorMsg('Local AI Server is disabled. Enable it in Settings -> AI Engine & Speed.');
          return null;
        }
        loadedModeRef.current = 'local-server';
        loadedBackendRef.current = 'local-server';
        setActiveBackend('local-server');
        setIsReady(true);
        setStatus(`Connected to ${settings.localServer.modelName || 'Local Server'}`);
        return 'local-server';
      }

      if (!isChatModelKey(mode)) {
        return null;
      }

      setIsLoadingModel(true);
      setErrorMsg(null);
      setLoadProgress({
        percent: 2,
        remainingPercent: 98,
        phaseLabel: `Initializing ${CHAT_MODELS[mode].label}...`,
      });
      setRuntimeStats('');
      await teardownEngines();
      const mySessionId = loadSessionIdRef.current;

      const isMobileUa =
        typeof window !== 'undefined' &&
        (window.innerWidth < 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
      const hasEnoughGpuBuffer =
        capabilities?.maxBufferMB === null || capabilities?.maxBufferMB === undefined
          ? !isMobileUa
          : capabilities.maxBufferMB >= 256;

      const tryWebGPU =
        preference === 'webgpu' ||
        (preference === 'auto' &&
          Boolean(capabilities?.webgpuAvailable) &&
          !isMobileUa &&
          hasEnoughGpuBuffer);

      try {
        if (tryWebGPU) {
          setStatus(`Starting ${CHAT_MODELS[mode].label} on GPU...`);
          await loadWebLLMEngine(mode);
          if (loadSessionIdRef.current !== mySessionId) return null;
          return 'webgpu-webllm';
        } else {
          setStatus(`Starting ${CHAT_MODELS[mode].label} in CPU mode...`);
          await loadWasmEngine(mode);
          if (loadSessionIdRef.current !== mySessionId) return null;
          return 'wasm-transformers';
        }
      } catch (err) {
        if (loadSessionIdRef.current !== mySessionId) return null;
        const message = err instanceof Error ? err.message : String(err);
        if (preference === 'auto' && tryWebGPU) {
          setStatus('GPU unavailable — switching to CPU fallback...');
          await teardownEngines();
          const fallbackSessionId = loadSessionIdRef.current;
          try {
            await loadWasmEngine(mode);
            if (loadSessionIdRef.current !== fallbackSessionId) return null;
            return 'wasm-transformers';
          } catch (fallbackErr) {
            if (loadSessionIdRef.current !== fallbackSessionId) return null;
            const fbMsg =
              fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
            setErrorMsg(`Could not load model: ${fbMsg}`);
            return null;
          }
        }
        setErrorMsg(`Could not load model: ${message}`);
        return null;
      } finally {
        setIsLoadingModel(false);
      }
    },
    [
      capabilities?.webgpuAvailable,
      ggufFiles,
      loadDolphinModel,
      loadLocalGgufFiles,
      loadWasmEngine,
      loadWebLLMEngine,
      settings.localServer.enabled,
      settings.localServer.modelName,
      teardownEngines,
    ]
  );

  useEffect(() => {
    const handleActivateServer = () => {
      void (async () => {
        if (loadedBackendRef.current && loadedBackendRef.current !== 'local-server') {
          await teardownEngines();
        }
        setModelMode('local-server');
        loadedModeRef.current = 'local-server';
        loadedBackendRef.current = 'local-server';
        setActiveBackend('local-server');
        setIsReady(true);
        setErrorMsg(null);
        setStatus(
          `Live API Ready: ${settings.localServer.modelName || 'Connected Server'}`
        );
      })();
    };
    window.addEventListener(ACTIVATE_LOCAL_SERVER_EVENT, handleActivateServer);
    return () => {
      window.removeEventListener(ACTIVATE_LOCAL_SERVER_EVENT, handleActivateServer);
    };
  }, [settings.localServer.modelName, teardownEngines]);

  const handleSelectMode = async (mode: ModelSourceMode) => {
    setModelMode(mode);
    setErrorMsg(null);
    setShowComposerDropdown(false);
    if (loadedModeRef.current && loadedModeRef.current !== mode) {
      await teardownEngines();
      setStatus(
        mode === 'local-gguf'
          ? 'Pick a .gguf file from your PC to start.'
          : mode === 'local-server'
            ? `Switched to Local Server (${settings.localServer.modelName}).`
            : isDolphinModelKey(mode)
              ? `Switched to ${DOLPHIN_MODELS[mode].label} (Uncensored). Send a message or download now.`
              : `Switched to ${CHAT_MODELS[mode].label}. Send a message or pre-load below.`
      );
    }
  };

  const handleGgufPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length === 0) return;
    setGgufFiles(picked);
    setModelMode('local-gguf');
    void loadLocalGgufFiles(picked, 'local-gguf');
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length === 0) return;

    const added: AttachedTextFile[] = [];
    for (const f of picked) {
      try {
        const text = await readUploadedFileAsText(f, {
          ocrLang: settings.ocrLang,
          onStatus: (m) => setStatus(m),
        });
        if (text) {
          added.push({ name: f.name, sizeBytes: f.size, text });
          toast.success(`Attached "${f.name}"`, {
            description: `${text.length.toLocaleString()} characters extracted`,
          });
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    }
    if (added.length > 0) {
      setAttachedFiles((prev) => [...prev, ...added]);
    }
  };

  const handleSaveAttachmentToKb = async (idx: number) => {
    const item = attachedFiles[idx];
    if (!item || item.savedToKb) return;
    const ext = item.name.split('.').pop()?.toUpperCase() || 'TEXT';
    await addKnowledgeDocument(item.name, ext, item.sizeBytes, chunkText(item.text));
    setAttachedFiles((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, savedToKb: true } : f))
    );
    onKnowledgeUpdated?.();
    setStatus(`Saved "${item.name}" to Knowledge Base.`);
  };

  const handlePromptChange = (val: string) => {
    setPrompt(val);
    const match = val.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      setMentionFilter(match[1].toLowerCase());
      setShowSourcePicker(false);
    } else {
      setMentionFilter(null);
    }
  };

  const handleTogglePinSource = (doc: KnowledgeDoc, stripAtToken = false) => {
    setSelectedSources((prev) => {
      const exists = prev.some((d) => d.id === doc.id);
      if (exists && !stripAtToken) {
        return prev.filter((d) => d.id !== doc.id);
      }
      return exists ? prev : [...prev, doc];
    });
    if (stripAtToken) {
      setPrompt((prev) => prev.replace(/(?:^|\s)@[^\s@]*$/, (m) => (m.startsWith(' ') ? ' ' : '')));
      setMentionFilter(null);
    }
    textareaRef.current?.focus();
  };

  const findRelevantKbPassages = async (
    queryText: string,
    pinnedDocs: KnowledgeDoc[]
  ): Promise<{ contextText: string | null; citations: ChatCitation[] }> => {
    // Hard gate (retrieval layer): when Automatic Knowledge Grounding is OFF,
    // NO document may enter context/citations — not via auto-RAG, not via
    // pinned @ sources, not via inline @Title mentions. The toggle is the
    // single authority; the UI cannot bypass it.
    if (!useKnowledgeBase) return { contextText: null, citations: [] };
    const pinnedIds = new Set(pinnedDocs.map((d) => d.id).filter((id): id is number => id != null));

    const allChunks = await db.knowledgeChunks.toArray();
    if (allChunks.length === 0) return { contextText: null, citations: [] };

    // Also match inline @DocumentTitle references in prompt text
    const lowerQuery = queryText.toLowerCase();
    for (const d of kbDocs) {
      if (d.id != null && lowerQuery.includes(`@${d.title.toLowerCase()}`)) {
        pinnedIds.add(d.id);
      }
    }

    const words = lowerQuery.split(/\W+/).filter((w) => w.length >= 3);
    const candidateChunks =
      pinnedIds.size > 0
        ? allChunks.filter((c) => pinnedIds.has(c.docId))
        : allChunks;

    const scored = (candidateChunks.length > 0 ? candidateChunks : allChunks)
      .map((c) => {
        const hay = `${c.docTitle} ${c.text}`.toLowerCase();
        let hits = pinnedIds.has(c.docId) ? 5 : 0;
        for (const w of words) {
          if (hay.includes(w)) hits += 1;
        }
        return { chunk: c, hits };
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    const picked = scored.slice(0, pinnedIds.size > 0 ? 5 : 3);
    if (picked.length === 0) return { contextText: null, citations: [] };

    const citations: ChatCitation[] = [];
    const seenDoc = new Set<string>();
    for (const p of picked) {
      const key = `${p.chunk.docId}`;
      if (seenDoc.has(key)) continue;
      seenDoc.add(key);
      citations.push({
        docId: p.chunk.docId,
        title: p.chunk.docTitle,
        chunkIndex: p.chunk.chunkIndex + 1,
        excerpt: p.chunk.text.slice(0, 180).replace(/\s+/g, ' ').trim(),
        sourceType: 'kb',
      });
    }

    return {
      contextText: picked
        .map((p) => `[Source: ${p.chunk.docTitle} · Section #${p.chunk.chunkIndex + 1}]\n${p.chunk.text}`)
        .join('\n\n'),
      citations,
    };
  };

  const handleSend = async (customPrompt?: string) => {
    const userText = (customPrompt ?? prompt).trim();
    if (!userText || isLoadingModel || isGenerating) return;

    if (modelMode === 'local-gguf' && ggufFiles.length === 0 && !wllamaRef.current) {
      setErrorMsg('Choose a .gguf file from your PC first, or pick one of the preset AI models.');
      return;
    }

    setErrorMsg(null);
    setMentionFilter(null);
    setShowSourcePicker(false);
    if (!customPrompt) setPrompt('');

    const targetThreadId = activeThreadIdRef.current;
    const previousHistory = messages;

    // Step 1: Deterministic Fast-Path Intent Router (<15ms zero-LLM resolution)
    const stepBaseAt = performance.now();
    setExecutionSteps([
      { id: 'intent', label: 'Intent Router', status: 'running', detail: 'Checking fast-path rules' },
    ]);
    const intentDecision = await routeDeterministicIntent(userText, {
      listKnowledgeDocs: async () =>
        kbDocs.map((d) => ({ title: d.title, fileType: d.fileType, chunkCount: d.chunkCount })),
      searchCatalogProducts: async (q) => {
        const all = await db.products.toArray();
        const kw = q.toLowerCase();
        if (kw.includes('low stock')) {
          return all.filter((p) => p.stock <= 10);
        }
        return all.filter((p) =>
          `${p.sku} ${p.name} ${p.category} ${p.description}`.toLowerCase().includes(kw)
        );
      },
    });

    if (intentDecision.handled && intentDecision.reply) {
      const fastMsgs: ChatMessage[] = [
        ...previousHistory,
        { role: 'user', content: userText },
        { role: 'assistant', content: intentDecision.reply },
      ];
      setMessages(fastMsgs);
      await persistMessages(targetThreadId, fastMsgs);
      setExecutionSteps([
        {
          id: 'intent',
          label: intentDecision.summaryLabel || 'Fast-Path Resolved',
          status: 'done',
          detail: 'Bypassed heavy LLM inference cleanly',
          durationMs: intentDecision.latencyMs,
        },
      ]);
      setRuntimeStats(
        `${intentDecision.summaryLabel ?? 'Fast-Path'} · ${intentDecision.latencyMs} ms (0 LLM tokens)`
      );
      window.dispatchEvent(
        new CustomEvent('localmind:notify', {
          detail: {
            category: 'activity',
            status: 'success',
            title: intentDecision.summaryLabel ?? 'Instant Route Answered',
            description: `Resolved "${userText.slice(0, 42)}" in ${intentDecision.latencyMs} ms without waking GPU/CPU models.`,
          },
        })
      );
      return;
    }

    setExecutionSteps([
      {
        id: 'intent',
        label: 'Intent Router',
        status: 'done',
        detail: 'Requires LLM generation',
        durationMs: Math.round(performance.now() - stepBaseAt),
      },
      { id: 'rag', label: 'Knowledge & ERP Grounding', status: 'running' },
    ]);

    const kbResult = await findRelevantKbPassages(userText, selectedSources);
    setExecutionSteps((prev) => [
      prev[0],
      {
        id: 'rag',
        label: 'Knowledge & ERP Grounding',
        status: 'done',
        detail:
          kbResult.citations.length > 0
            ? `${kbResult.citations.length} source(s) matched`
            : 'No KB chunks required',
        durationMs: Math.round(performance.now() - stepBaseAt),
      },
      {
        id: 'infer',
        label:
          modelMode === 'local-server'
            ? `Streaming Live API (${settings.localServer.modelName})`
            : `Running ${compactModelName}`,
        status: 'running',
      },
    ]);
    const attachedContext =
      attachedFiles.length > 0
        ? attachedFiles
            .map((f) => `[Attached file: ${f.name}]\n${f.text.slice(0, 3500)}`)
            .join('\n\n')
        : null;

    const turnCitations: ChatCitation[] = [...kbResult.citations];
    if (ragContext) {
      turnCitations.push({
        title: 'ERP Catalog Search Results',
        excerpt: ragContext.slice(0, 160).replace(/\s+/g, ' ').trim(),
        sourceType: 'catalog',
      });
    }
    for (const f of attachedFiles) {
      turnCitations.push({
        title: f.name,
        excerpt: f.text.slice(0, 150).replace(/\s+/g, ' ').trim(),
        sourceType: 'attachment',
      });
    }
    const msgCitations = turnCitations.length > 0 ? turnCitations : undefined;

    const contextBlocks = [
      ragContext ? `Catalog / Search Context:\n${ragContext}` : null,
      kbResult.contextText ? `Pinned & Knowledge Base Sources:\n${kbResult.contextText}` : null,
      attachedContext ? `User Attached Files:\n${attachedContext}` : null,
    ].filter(Boolean);

    const hasUrduOrArabic = /[\u0600-\u06FF]/.test(userText);
    const customPrefix = settings.customSystemPrompt.trim()
      ? `${settings.customSystemPrompt.trim()}\n\n`
      : '';
    const urduScriptRule =
      hasUrduOrArabic || settings.voiceLang.startsWith('ur')
        ? ' STRICT URDU SCRIPT RULE: Reply in pure Pakistani Urdu using Arabic/Nastaliq Urdu script ONLY (اردو حروفِ تہجی، مثلاً آپ کی کیا مدد کروں). NEVER output Hindi Devanagari script (अ आ इ...).'
        : '';
    const systemContent =
      customPrefix +
      (contextBlocks.length > 0
        ? `You are an expert assistant. Answer cleanly using Markdown headings, bullet points, or tables when helpful, and ground your answer accurately in these local sources:${urduScriptRule}\n\n${contextBlocks.join('\n\n')}`
        : hasUrduOrArabic
          ? `You are a helpful, well-structured assistant.${urduScriptRule} Give practical answers using clean formatting.`
          : `You are a helpful, well-structured assistant.${urduScriptRule} Keep answers clear, direct, and well formatted.`);

    const tokenLimit = RESPONSE_LENGTH_TOKENS[settings.responseLength];

    const optimistic: ChatMessage[] = [
      ...previousHistory,
      { role: 'user', content: userText },
      { role: 'assistant', content: '', citations: msgCitations },
    ];
    setMessages(optimistic);

    let backend = loadedBackendRef.current;
    const needsWllamaReload =
      backend === 'wllama-gguf' && (!wllamaRef.current || !wllamaRef.current.isModelLoaded());
    if (!backend || loadedModeRef.current !== modelMode || needsWllamaReload) {
      // Never silently start a multi-hundred-MB download on Enter while the
      // user thinks nothing happened. Built-in models require an explicit
      // Download & Load tap (welcome screen / model sheet); Live API and
      // already-cached models load immediately.
      const needsExplicitDownload =
        isChatModelKey(modelMode) && !isSelectedBuiltInCached && !isCachedInWebLLM;
      if (needsExplicitDownload) {
        setMessages(previousHistory);
        setPrompt(userText);
        setErrorMsg(
          `${compactModelName} is not downloaded yet. Tap “Download & Load” above (or open the model switcher) — a first download can be several hundred MB. Your message is kept in the box.`
        );
        return;
      }
      backend = await ensureModelLoaded(modelMode, enginePreference);
      if (!backend) {
        setMessages(previousHistory);
        setPrompt(userText);
        return;
      }
    }

    inferStartedAtRef.current = performance.now();
    setIsGenerating(true);

    // Keep recent 8 turns so context prefill & Live Cloud HTTP payloads remain fast,
    // then token-trim to the active backend's window so Ollama/LM Studio/local
    // models never reject with "request exceeds context size".
    const recentHistory = previousHistory.slice(-8);
    const requestContextSize =
      backend === 'local-server'
        ? Math.max(settings.cpuContextSize, 4096)
        : settings.cpuContextSize;
    const apiMessages = trimMessagesToContext(
      [
        { role: 'system' as const, content: systemContent },
        ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: userText },
      ],
      requestContextSize,
      tokenLimit
    );

    if (backend === 'local-server') {
      const controller = new AbortController();
      localServerAbortRef.current = controller;
      const startedAt = performance.now();
      let fullReply = '';
      let latestBuffered = '';
      let streamStats: LocalChatStreamStats | undefined;

      const commitStreamText = (txt: string) => {
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === 'assistant') {
            copy[copy.length - 1] = { ...copy[copy.length - 1], content: txt };
          }
          return copy;
        });
      };

      try {
        fullReply = await streamLocalServerChat({
          settings: settings.localServer,
          messages: apiMessages,
          temperature,
          maxTokens: tokenLimit,
          contextSize: requestContextSize,
          signal: controller.signal,
          onToken: (textSoFar) => {
            latestBuffered = textSoFar;
            if (streamRafRef.current === null) {
              streamRafRef.current = window.requestAnimationFrame(() => {
                streamRafRef.current = null;
                commitStreamText(latestBuffered);
              });
            }
          },
          onStats: (s) => {
            streamStats = s;
          },
        });
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        const finalMsgs: ChatMessage[] = [
          ...previousHistory,
          { role: 'user', content: userText },
          { role: 'assistant', content: fullReply || '(empty)', citations: msgCitations },
        ];
        setMessages(finalMsgs);
        await persistMessages(targetThreadId, finalMsgs);
        setExecutionSteps((prev) =>
          prev.map((s) =>
            s.id === 'infer'
              ? {
                  ...s,
                  status: 'done',
                  durationMs: streamStats?.totalMs ?? Math.round(performance.now() - startedAt),
                }
              : s
          )
        );
        const sec = Math.max((performance.now() - startedAt) / 1000, 0.01);
        setRuntimeStats(
          streamStats
            ? `Live API (${settings.localServer.modelName}) · TTFB ${streamStats.ttfbMs} ms · ${streamStats.tokensPerSec} chunks/s · ${(streamStats.totalMs / 1000).toFixed(2)}s`
            : `Live API (${settings.localServer.modelName}) · ${sec.toFixed(1)}s`
        );
        if (settings.autoSpeakReplies && fullReply) {
          speakText(fullReply, settings.voiceLang, {
            rate: settings.ttsRate,
            voiceUri: settings.ttsVoiceUri || undefined,
            onNotice: (m) => toast.info(m),
          });
        }
      } catch (err) {
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        if ((err as Error)?.name !== 'AbortError') {
          setErrorMsg(err instanceof Error ? err.message : String(err));
        }
      } finally {
        localServerAbortRef.current = null;
        setIsGenerating(false);
      }
      return;
    }

    if (backend === 'webgpu-webllm' && webllmEngineRef.current) {
      try {
        const chunks = await webllmEngineRef.current.chat.completions.create({
          messages: apiMessages,
          stream: true,
          temperature,
          max_tokens: tokenLimit,
        });

        let fullReply = '';
        // rAF-batch commits (same pattern as local-server path): a setState
        // per token re-renders the whole thread dozens of times/sec.
        let pendingText = '';
        const flushPending = () => {
          streamRafRef.current = null;
          const txt = pendingText;
          setMessages((prev) => {
            const copy = [...prev];
            if (copy.length > 0 && copy[copy.length - 1].role === 'assistant') {
              copy[copy.length - 1] = { ...copy[copy.length - 1], content: txt };
            }
            return copy;
          });
        };
        for await (const chunk of chunks) {
          fullReply += chunk.choices[0]?.delta?.content || '';
          pendingText = fullReply;
          if (streamRafRef.current === null) {
            streamRafRef.current = window.requestAnimationFrame(flushPending);
          }
        }
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        const finalMsgs: ChatMessage[] = [
          ...previousHistory,
          { role: 'user', content: userText },
          { role: 'assistant', content: fullReply || '(empty)', citations: msgCitations },
        ];
        await persistMessages(targetThreadId, finalMsgs);
        markInferStepDone();
        setRuntimeStats(await webllmEngineRef.current.runtimeStatsText());
        if (settings.autoSpeakReplies && fullReply) {
          speakText(fullReply, settings.voiceLang, {
            rate: settings.ttsRate,
            voiceUri: settings.ttsVoiceUri || undefined,
            onNotice: (m) => toast.info(m),
          });
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    if (backend === 'wllama-gguf' && wllamaRef.current) {
      const controller = new AbortController();
      ggufAbortRef.current = controller;
      const startedAt = performance.now();
      let tokenHits = 0;
      let fullReply = '';
      let pendingText = '';

      const runWllamaAttempt = async () => {
        if (!wllamaRef.current || !wllamaRef.current.isModelLoaded()) {
          const reloaded = await ensureModelLoaded(modelMode, enginePreference);
          if (reloaded !== 'wllama-gguf' || !wllamaRef.current) {
            throw new Error('Could not reload GGUF model.');
          }
        }
        const stream = await wllamaRef.current.createChatCompletion({
          messages: apiMessages,
          stream: true,
          temperature,
          max_tokens: tokenLimit,
          abortSignal: controller.signal,
        });

        for await (const chunk of stream) {
          const piece = chunk.choices[0]?.delta?.content ?? '';
          if (piece) {
            fullReply += piece;
            tokenHits += 1;
            // rAF-batch (see WebLLM path): never setState per token.
            pendingText = fullReply;
            if (streamRafRef.current === null) {
              streamRafRef.current = window.requestAnimationFrame(() => {
                streamRafRef.current = null;
                const txt = pendingText;
                setMessages((prev) => {
                  const copy = [...prev];
                  if (copy.length > 0 && copy[copy.length - 1].role === 'assistant') {
                    copy[copy.length - 1] = { ...copy[copy.length - 1], content: txt };
                  }
                  return copy;
                });
              });
            }
          }
        }
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
      };

      try {
        try {
          await runWllamaAttempt();
        } catch (firstErr) {
          const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          const aborted =
            controller.signal.aborted ||
            (firstErr instanceof Error && firstErr.name === 'WllamaAbortError');
          if (
            !aborted &&
            tokenHits === 0 &&
            (firstMsg.includes('unloaded') || firstMsg.includes('not yet called'))
          ) {
            // Browser worker was evicted or exited — cleanly reload once and retry
            await teardownEngines();
            const reloaded = await ensureModelLoaded(modelMode, enginePreference);
            if (reloaded !== 'wllama-gguf' || !wllamaRef.current) {
              throw firstErr;
            }
            await runWllamaAttempt();
          } else {
            throw firstErr;
          }
        }

        const finalMsgs: ChatMessage[] = [
          ...previousHistory,
          { role: 'user', content: userText },
          { role: 'assistant', content: fullReply || '(stopped)', citations: msgCitations },
        ];
        await persistMessages(targetThreadId, finalMsgs);
        const sec = Math.max((performance.now() - startedAt) / 1000, 0.01);
        markInferStepDone(Math.round(sec * 1000));
        setRuntimeStats(
          `Local GGUF (WASM) · ${(tokenHits / sec).toFixed(1)} tok/s · ${sec.toFixed(1)}s`
        );
        if (settings.autoSpeakReplies && fullReply) {
          speakText(fullReply, settings.voiceLang, {
            rate: settings.ttsRate,
            voiceUri: settings.ttsVoiceUri || undefined,
            onNotice: (m) => toast.info(m),
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'WllamaAbortError') {
          await persistMessages(targetThreadId, [
            ...previousHistory,
            { role: 'user', content: userText },
            { role: 'assistant', content: fullReply || '(stopped)', citations: msgCitations },
          ]);
        } else {
          const errText = err instanceof Error ? err.message : String(err);
          setErrorMsg(
            errText.includes('unloaded')
              ? 'Local GGUF worker stopped unexpectedly (usually low browser tab memory). Try a smaller .gguf (e.g. 0.5B–1B) or click Send to reload.'
              : errText
          );
          if (errText.includes('unloaded')) {
            await teardownEngines();
          }
        }
      } finally {
        ggufAbortRef.current = null;
        setIsGenerating(false);
      }
      return;
    }

    if (backend === 'wasm-transformers' && wasmWorkerRef.current) {
      wasmWorkerRef.current.postMessage({
        type: 'generate',
        payload: {
          messages: apiMessages,
          maxNewTokens: tokenLimit,
          temperature,
        },
      });
    }
  };

  const handleStop = () => {
    if (activeBackend === 'local-server' && localServerAbortRef.current) {
      localServerAbortRef.current.abort();
      setIsGenerating(false);
    } else if (activeBackend === 'webgpu-webllm' && webllmEngineRef.current) {
      webllmEngineRef.current.interruptGenerate();
      setIsGenerating(false);
    } else if (activeBackend === 'wllama-gguf' && ggufAbortRef.current) {
      ggufAbortRef.current.abort();
      setIsGenerating(false);
    } else if (activeBackend === 'wasm-transformers' && wasmWorkerRef.current) {
      wasmWorkerRef.current.postMessage({ type: 'abort' });
      setIsGenerating(false);
    }
  };

  const handleClearCache = async () => {
    if (isDolphinModelKey(modelMode)) {
      await deleteCachedGguf(DOLPHIN_MODELS[modelMode].url);
      await refreshPartialDownloads();
      setStatus(`Cleared cached ${DOLPHIN_MODELS[modelMode].shortLabel} model.`);
      return;
    }
    if (!isChatModelKey(modelMode)) return;
    const shaderF16 = capabilities?.shaderF16 ?? true;
    const webllmId = resolveWebLLMModelId(modelMode, shaderF16);
    try {
      await deleteModelAllInfoInCache(webllmId);
      setIsCachedInWebLLM(false);
      setStatus('Cleared saved offline model cache.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const buildTranscript = () =>
    messages
      .map((m) => `### ${m.role === 'user' ? 'You' : 'Assistant'}\n${m.content}`)
      .join('\n\n');

  const handleShareTranscript = async () => {
    const txt = buildTranscript();
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      setSharedTranscript(true);
      window.setTimeout(() => setSharedTranscript(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleExportMarkdown = () => {
    const txt = `# ${activeThreadTitle}\n\n${buildTranscript()}`;
    const blob = new Blob([txt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeThreadTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePresetSpec = isChatModelKey(modelMode) ? CHAT_MODELS[modelMode] : null;
  const activeDolphinSpec = isDolphinModelKey(modelMode) ? DOLPHIN_MODELS[modelMode] : null;
  const totalSelectedGgufBytes = ggufFiles.reduce((sum, f) => sum + f.size, 0);
  const isLargeGguf = totalSelectedGgufBytes > 1.8 * 1024 * 1024 * 1024;
  const totalPartialSavedMB =
    partialDownloads.reduce((sum, item) => sum + item.loadedBytes, 0) / (1024 * 1024);

  const isSelectedDolphinCached =
    activeDolphinSpec !== null &&
    (vault ? findCachedDolphinInVault(vault, activeDolphinSpec.key) : cachedGgufUrls.includes(activeDolphinSpec.url));
  const isSelectedBuiltInCached =
    activePresetSpec !== null &&
    (isCachedInWebLLM ||
      Boolean(vault?.cachedWebLLMKeys.includes(activePresetSpec.key)) ||
      Boolean(vault?.cachedOnnxKeys.includes(activePresetSpec.key)));
  const canClearSelectedCache = isCachedInWebLLM || isSelectedDolphinCached;

  const filteredMentionDocs =
    mentionFilter !== null
      ? kbDocs.filter((d) => d.title.toLowerCase().includes(mentionFilter))
      : kbDocs;

  const thinkingLabel = isLoadingModel
    ? status || 'Preparing local AI model'
    : 'Generating response locally';

  // SINGLE SOURCE OF TRUTH for every model label (top bar, composer switcher,
  // placeholder, sheets). When a GGUF/Dolphin file is the loaded backend, the
  // loaded file name wins over the merely-selected preset — this was the bug
  // where the top bar said "GGUF Ready" while the composer still showed the
  // old preset. Dolphin loads set modelMode to the dolphin key via
  // loadLocalGgufFiles(targetMode), local files keep 'local-gguf'.
  const loadedGgufLabel =
    activeBackend === 'wllama-gguf' ? (ggufLoadedName ?? null) : null;
  const compactModelName =
    modelMode === 'local-server'
      ? settings.localServer.modelName || 'Live API'
      : loadedGgufLabel
        ? loadedGgufLabel.replace(/\.gguf$/i, '')
        : modelMode === 'local-gguf'
          ? ggufLoadedName ?? 'Local .gguf'
          : activeDolphinSpec
            ? activeDolphinSpec.shortLabel
            : activePresetSpec
              ? FRIENDLY_TAGS[activePresetSpec.key].shortName
              : 'Fast & Light';

  const contextBudget = useMemo(
    () =>
      computeContextBudget({
        systemText: 'LocalMind enterprise system prompt',
        pinnedSourcesText: selectedSources.map((d) => d.title).join(' '),
        ragText: ragContext ?? '',
        attachmentsText: attachedFiles.map((f) => f.text.slice(0, 3500)).join('\n'),
        historyText: messages.map((m) => m.content).join('\n'),
        currentPromptText: prompt,
        reservedOutputTokens: RESPONSE_LENGTH_TOKENS[settings.responseLength],
        maxContextTokens:
          modelMode === 'local-server'
            ? Math.max(settings.cpuContextSize, 4096)
            : settings.cpuContextSize,
      }),
    [
      attachedFiles,
      messages,
      modelMode,
      prompt,
      ragContext,
      selectedSources,
      settings.cpuContextSize,
      settings.responseLength,
    ]
  );

  const compactModelBadge = isReady
    ? activeBackend === 'local-server'
      ? 'Live API Ready'
      : activeBackend === 'webgpu-webllm'
        ? 'GPU Ready'
        : activeBackend === 'wllama-gguf'
          ? activeDolphinSpec
            ? 'Uncensored Ready'
            : 'GGUF Ready'
          : 'CPU Ready'
    : modelMode === 'local-server'
      ? settings.localServer.enabled
        ? 'Live API Ready'
        : 'Live API Off'
      : partialDownloads.length > 0
        ? `${totalPartialSavedMB.toFixed(0)} MB saved`
        : isSelectedDolphinCached
          ? 'Cached Offline'
          : activeDolphinSpec
            ? `${activeDolphinSpec.params} · ${activeDolphinSpec.approxDownloadLabel}`
            : activePresetSpec
              ? `${activePresetSpec.params} · ${activePresetSpec.approxDownloadLabel}`
              : 'Pick .gguf';

  const handleClearPartialDownloads = async () => {
    await clearPartialDownloads();
    setPartialDownloads([]);
    setStatus('Cleared incomplete model download chunks.');
  };

  return (
    <div className="flex h-full min-h-0 flex-1 w-full flex-col gap-2">
      {/* Compact Studio Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-border-button-default bg-background-primary-default px-3 py-1.5 shadow-card sm:px-3.5 sm:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowControlsSheet(true)}
            className="flex min-w-0 items-center gap-2 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-left transition hover:border-accent-500/50 hover:bg-background-secondary-hover"
            title="Switch model or open Studio Controls"
          >
            <span
              className={cx(
                'size-2 shrink-0 rounded-full',
                isReady
                  ? 'bg-emerald-500'
                  : partialDownloads.length > 0
                    ? 'bg-amber-500'
                    : isSelectedDolphinCached || isSelectedBuiltInCached || isCachedInWebLLM
                      ? 'bg-accent-500'
                      : 'bg-text-tertiary'
              )}
            />
            {activeDolphinSpec && <Flame className="size-3.5 shrink-0 text-amber-500" />}
            <span className="truncate text-caption-1-semibold text-text-primary">
              {compactModelName}
            </span>
            <span className="hidden rounded-md bg-background-primary-default px-1.5 py-0.5 text-caption-2-medium text-text-secondary sm:inline-block">
              {compactModelBadge}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-text-secondary" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isReady && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleUnloadModel()}
              title="Unload model from RAM / GPU VRAM"
              className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary disabled:opacity-50"
            >
              <RiShutDownLine className="size-3.5" />
              <span className="hidden sm:inline">Unload</span>
            </button>
          )}

          {!isReady && !isLoadingModel && partialDownloads.length > 0 && modelMode !== 'local-gguf' && (
            <button
              type="button"
              onClick={() => void ensureModelLoaded(modelMode, enginePreference)}
              title="Resume paused model download"
              className="inline-flex items-center gap-1 rounded-xl border border-accent-500/40 bg-accent-500/12 px-2.5 py-1.5 text-caption-1-semibold text-accent-500 hover:bg-accent-500/20"
            >
              <Play className="size-3.5 fill-current" />
              <span>Resume ({totalPartialSavedMB.toFixed(0)} MB)</span>
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onNewChat}
              title="Start new thread"
              className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
            >
              <RiRestartLine className="size-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowContextModal(true)}
            title="Context window token budget"
            className="hidden rounded-xl border border-border-button-default bg-background-secondary-default px-2 py-1 text-caption-2-semibold text-text-secondary hover:text-text-primary sm:inline-flex"
          >
            Ctx {contextBudget.usedPercent}%
          </button>

          <button
            type="button"
            onClick={() => setShowControlsSheet(true)}
            title="Open Models & Studio Controls"
            aria-label="Open studio controls"
            className="inline-flex size-8 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary"
          >
            <SlidersHorizontal className="size-3.5" />
          </button>

          <Dropdown>
            <DropdownTrigger
              aria-label="Chat actions menu"
              className="inline-flex size-8 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary"
            >
              <RiMore2Fill className="size-4" />
            </DropdownTrigger>
            <DropdownPopover aria-label="Chat options" placement="bottom end">
              <DropdownGroup label="Studio & Context">
                <DropdownItem onSelect={() => setShowControlsSheet(true)}>
                  <span>Models &amp; Engine Controls</span>
                </DropdownItem>
                <DropdownItem onSelect={() => setShowContextModal(true)}>
                  <span className="flex w-full items-center justify-between gap-2">
                    <span>Context Window Budget</span>
                    <span className="font-mono text-caption-2-semibold text-accent-500">
                      {contextBudget.usedPercent}%
                    </span>
                  </span>
                </DropdownItem>
                <DropdownItem onSelect={() => setUseKnowledgeBase((v) => !v)}>
                  <span>Knowledge Base Grounding: {useKnowledgeBase ? 'ON' : 'OFF'}</span>
                </DropdownItem>
              </DropdownGroup>
              {messages.length > 0 && (
                <>
                  <DropdownDivider />
                  <DropdownGroup label="Thread Actions">
                    <DropdownItem onSelect={() => void handleShareTranscript()}>
                      <span>Copy Full Transcript</span>
                    </DropdownItem>
                    <DropdownItem onSelect={handleExportMarkdown}>
                      <span>Export Thread (.md)</span>
                    </DropdownItem>
                    <DropdownItem onSelect={onNewChat}>
                      <span>New Chat Thread</span>
                    </DropdownItem>
                  </DropdownGroup>
                </>
              )}
              {(isReady || canClearSelectedCache) && (
                <>
                  <DropdownDivider />
                  <DropdownGroup label="Memory & Cache">
                    {isReady && (
                      <DropdownItem onSelect={() => void handleUnloadModel()}>
                        <span className="text-status-rose-text font-medium">Unload Model (Free RAM)</span>
                      </DropdownItem>
                    )}
                    {canClearSelectedCache && (
                      <DropdownItem onSelect={() => void handleClearCache()}>
                        <span>Clear Offline Model Cache</span>
                      </DropdownItem>
                    )}
                  </DropdownGroup>
                </>
              )}
            </DropdownPopover>
          </Dropdown>
        </div>
      </div>

      {/* Compact Vault & Storage Strip (single line so Chat area keeps full vertical focus) */}
      {vault?.storage.isLikelyIncognito && !hideIncognitoNotice && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-status-yellow-text/30 bg-status-yellow-background px-3 py-1.5 text-caption-1-medium text-status-yellow-text"
        >
          <span className="min-w-0 truncate">
            Incognito storage — models clear on close unless saved to a Vault Folder.
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {isFolderVaultSupported() && (
              <button
                type="button"
                onClick={async () => {
                  const res = await linkModelVaultFolder();
                  if (res.ok) {
                    toast.success(`Linked "${res.name}" vault folder`);
                    await refreshPartialDownloads();
                  } else if (res.error) {
                    toast.error(res.error);
                  }
                }}
                className="rounded-lg border border-status-yellow-text/35 bg-background-primary-default/80 px-2 py-0.5 text-caption-2-semibold text-status-yellow-text hover:brightness-105"
              >
                Link Folder
              </button>
            )}
            <button
              type="button"
              onClick={() => setHideIncognitoNotice(true)}
              aria-label="Dismiss incognito notice"
              className="rounded p-0.5 text-status-yellow-text hover:opacity-75"
            >
              <RiCloseLine className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {vault?.folderPermissionNeeded && vault.linkedFolderName && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-status-blue-text/30 bg-status-blue-background px-3 py-1.5 text-caption-1-medium text-status-blue-text"
        >
          <span className="min-w-0 truncate">
            Vault &ldquo;{vault.linkedFolderName}&rdquo; paused — reconnect to load offline GGUFs.
          </span>
          <button
            type="button"
            onClick={async () => {
              const granted = await reconnectModelVaultFolder();
              if (granted) {
                toast.success('Local Model Vault reconnected');
                await refreshPartialDownloads();
              }
            }}
            className="shrink-0 rounded-lg bg-accent-500 px-2.5 py-0.5 text-caption-2-semibold text-text-white"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* RAG Context Banner */}
      {ragContext && (
        <div className="status-surface-ok flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-caption-1-medium">
          <div className="flex min-w-0 items-center gap-2">
            <RiSparkling2Line className="size-4 shrink-0" />
            <span className="truncate">Matched ERP products attached to this chat.</span>
          </div>
          <button
            type="button"
            onClick={onClearRagContext}
            className="shrink-0 rounded-lg px-2 py-0.5 text-caption-1-semibold underline hover:opacity-80"
          >
            Remove
          </button>
        </div>
      )}

      {/* Error Recovery Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="status-surface-err flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-caption-1-regular"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" />
            <p className="break-words">{errorMsg}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {isChatModelKey(modelMode) && enginePreference !== 'wasm' && (
              <button
                type="button"
                onClick={() => {
                  setEnginePreference('wasm');
                  setErrorMsg(null);
                  void ensureModelLoaded(modelMode, 'wasm');
                }}
                className="rounded-lg border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-1-semibold text-text-primary"
              >
                Try CPU Mode
              </button>
            )}
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="rounded-lg p-1 hover:bg-black/10"
            >
              <RiCloseLine className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Primary Chat Thread Surface — rich BoardUI card chrome restored
          (border + card shadow + comfortable padding; earlier flattening
          made sections look plain/broken). Content still spans the full
          width beside the left sidebar. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain rounded-2xl border border-border-button-default bg-background-primary-default p-3.5 shadow-card sm:rounded-3xl sm:p-5">
        {messages.length === 0 ? (
          <div className="relative m-auto flex max-w-2xl flex-col items-center gap-3.5 py-4 text-center">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-10 h-32 w-64 rounded-full bg-accent-500/15 blur-3xl"
            />
            <span className="relative inline-flex size-11 items-center justify-center rounded-2xl bg-gradient-to-b from-accent-500 to-accent-600 text-text-white shadow-nav-selected">
              <RiRobot2Line className="size-5" />
            </span>
            <div className="relative space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border-button-default bg-background-secondary-default px-3 py-0.5 text-caption-2-semibold text-text-secondary">
                {activeDolphinSpec ? (
                  <>
                    <Flame className="size-3.5 text-amber-500" />
                    Uncensored All-in-One · {activeDolphinSpec.params}
                  </>
                ) : activePresetSpec ? (
                  <>Built-in Edge AI · {activePresetSpec.params}</>
                ) : (
                  <>Local GGUF File Mode</>
                )}
              </div>
              <h2 className="text-title-2-semibold sm:text-title-1-semibold text-text-primary">
                LocalMind Private AI Workspace
              </h2>
              <p className="mx-auto max-w-lg text-body-2-regular text-text-secondary">
                {modelMode === 'local-gguf' ? (
                  ggufLoadedName ? (
                    <>
                      Loaded <strong>{ggufLoadedName}</strong> locally in WebAssembly.
                    </>
                  ) : (
                    'Select a .gguf file from your PC/phone, or pick any built-in or uncensored Dolphin model from the switcher below.'
                  )
                ) : modelMode === 'local-server' ? (
                  <>
                    Streaming via Live API <strong>{settings.localServer.modelName}</strong> ({settings.localServer.baseUrl}).
                  </>
                ) : activeDolphinSpec ? (
                  <>
                    <strong>{activeDolphinSpec.label}</strong> ({activeDolphinSpec.approxDownloadLabel}) —{' '}
                    {activeDolphinSpec.description}
                  </>
                ) : (
                  <>
                    <strong>{activePresetSpec?.label}</strong> ({activePresetSpec?.approxDownloadLabel}) runs 100% inside your browser with offline caching.
                  </>
                )}
              </p>
            </div>

            {!isReady && !isLoadingModel && modelMode === 'local-gguf' && (
              <button
                type="button"
                onClick={() => ggufInputRef.current?.click()}
                className="relative inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-body-2-semibold text-text-white shadow-nav-selected"
              >
                <RiFileUploadLine className="size-4" />
                Choose .gguf File from Disk
              </button>
            )}

            {!isReady && !isLoadingModel && modelMode !== 'local-gguf' && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void ensureModelLoaded(modelMode, enginePreference)}
                  className="relative inline-flex items-center gap-2 rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2 text-body-2-semibold text-text-primary transition hover:border-accent-500/60 hover:bg-background-secondary-hover"
                >
                  {modelMode === 'local-server' ? (
                    <>
                      <Server className="size-4 text-emerald-500" />
                      Connect {settings.localServer.modelName || 'Live API'}
                    </>
                  ) : partialDownloads.length > 0 ? (
                    <>
                      <Play className="size-4 text-accent-500" />
                      Resume Download ({totalPartialSavedMB.toFixed(1)} MB saved)
                    </>
                  ) : isSelectedDolphinCached || isCachedInWebLLM ? (
                    <>
                      <RiCheckLine className="size-4 text-emerald-500" />
                      Load Cached {compactModelName}
                    </>
                  ) : (
                    <>
                      <RiDownload2Line className="size-4 text-accent-500" />
                      Download &amp; Load {compactModelName} (
                      {activeDolphinSpec?.approxDownloadLabel ?? activePresetSpec?.approxDownloadLabel})
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowControlsSheet(true)}
                  className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-medium text-text-secondary hover:text-text-primary"
                >
                  All Models
                </button>
              </div>
            )}

            <div className="mt-1 grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  disabled={isLoadingModel || isGenerating}
                  onClick={() => void handleSend(card.prompt)}
                  className="flex flex-col gap-0.5 rounded-2xl border border-border-button-default bg-background-secondary-default p-3 text-left transition duration-150 hover:border-accent-500 hover:bg-background-secondary-hover disabled:opacity-50"
                >
                  <strong className="text-body-2-semibold text-text-primary">{card.title}</strong>
                  <span className="line-clamp-2 text-caption-1-regular text-text-secondary">
                    {card.prompt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {messages.map((msg, idx) => {
              const isLastAssistant =
                msg.role === 'assistant' && idx === messages.length - 1;
              const showLiveTrace =
                isLastAssistant && (isGenerating || isLoadingModel);
              return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={cx(
                  'flex items-start gap-2.5 sm:gap-3',
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                )}
              >
                <span
                  className={cx(
                    'mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-xl sm:size-8',
                    msg.role === 'user'
                      ? 'bg-gradient-to-b from-accent-500 to-accent-600 text-text-white shadow-nav-selected'
                      : 'border border-border-button-default bg-background-secondary-default text-accent-500'
                  )}
                >
                  {msg.role === 'user' ? (
                    <RiUser3Line className="size-4" />
                  ) : showLiveTrace ? (
                    <Spinner size="sm" className="text-accent-500" />
                  ) : (
                    <RiRobot2Line className="size-4" />
                  )}
                </span>

                <div
                  className={cx(
                    'group relative text-body-regular text-text-primary',
                    msg.role === 'user'
                      ? 'max-w-[85%] rounded-2xl border border-accent-500/30 bg-accent-500/10 px-3.5 py-2.5 sm:max-w-[75%] sm:px-4'
                      : 'min-w-0 flex-1 pt-0.5'
                  )}
                >
                  {showLiveTrace && (
                    <div className="mb-2.5 space-y-2">
                      <AgentThinking
                        variant={thinkingVariant}
                        tone="accent"
                        label={
                          isLoadingModel
                            ? thinkingLabel
                            : activeBackend === 'local-server'
                              ? `Streaming from ${settings.localServer.modelName || 'Live API'}`
                              : 'Generating response locally'
                        }
                        showTimer={true}
                      />
                      {executionSteps.length > 0 && (
                        <ExecutionTimeline
                          title="Execution Trace"
                          steps={executionSteps}
                          defaultExpanded={false}
                        />
                      )}
                    </div>
                  )}

                  {msg.role === 'assistant' ? (
                    msg.content ? (
                      <FormattedMessage content={msg.content} citations={msg.citations} />
                    ) : !showLiveTrace ? (
                      <div className="text-text-tertiary">...</div>
                    ) : null
                  ) : (
                    <div
                      dir="auto"
                      lang={/[\u0600-\u06FF]/.test(msg.content) ? 'ur' : undefined}
                      className={cx(
                        'whitespace-pre-wrap break-words',
                        /[\u0600-\u06FF]/.test(msg.content) && 'font-urdu text-right leading-[2.05]'
                      )}
                    >
                      {msg.content}
                    </div>
                  )}
                      {msg.role === 'assistant' && msg.content && (
                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(msg.content).catch(() => {});
                              setCopiedIdx(idx);
                              window.setTimeout(() => setCopiedIdx(null), 1400);
                            }}
                            title="Copy reply"
                            className="inline-flex items-center gap-1 text-caption-2-medium text-text-tertiary opacity-80 transition hover:text-text-primary group-hover:opacity-100"
                          >
                            {copiedIdx === idx ? (
                              <>
                                <RiCheckLine className="size-3.5 text-emerald-500" />
                                Copied
                              </>
                            ) : (
                              <>
                                <RiFileCopyLine className="size-3.5" />
                                Copy
                              </>
                            )}
                          </button>

                          <div
                            className={cx(
                              'inline-flex items-center overflow-hidden rounded-xl border transition',
                              speakingIdx === idx
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                                : 'border-border-button-default bg-background-secondary-default text-text-secondary'
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (speakingIdx === idx) {
                                  stopSpeaking();
                                  setSpeakingIdx(null);
                                } else {
                                  speakText(msg.content, settings.voiceLang, {
                                    rate: settings.ttsRate,
                                    voiceUri: settings.ttsVoiceUri || undefined,
                                    onStart: () => setSpeakingIdx(idx),
                                    onEnd: () =>
                                      setSpeakingIdx((curr) => (curr === idx ? null : curr)),
                                    onNotice: (m) => toast.info(m),
                                  });
                                }
                              }}
                              title={
                                speakingIdx === idx
                                  ? 'Stop listening'
                                  : `Listen in ${VOICE_LANGUAGES.find((l) => l.code === settings.voiceLang)?.label ?? settings.voiceLang}`
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-caption-2-medium hover:text-text-primary"
                            >
                              {speakingIdx === idx ? (
                                <>
                                  <VolumeX className="size-3.5" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="size-3.5" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>

                            <Dropdown>
                              <DropdownTrigger
                                aria-label="Change speech playback language"
                                className="inline-flex items-center gap-1 border-s border-separator-border/70 px-2 py-1 text-caption-2-semibold hover:bg-background-primary-default hover:text-text-primary"
                              >
                                <span>
                                  {VOICE_LANGUAGES.find((l) => l.code === settings.voiceLang)
                                    ?.shortLabel ?? 'LANG'}
                                </span>
                                <ChevronDown className="size-3 opacity-80" />
                              </DropdownTrigger>
                              <DropdownPopover aria-label="Listen Language Selector" placement="bottom start">
                                <DropdownGroup label="Listen Language">
                                  {VOICE_LANGUAGES.map((lang) => {
                                    const isSelectedLang = settings.voiceLang === lang.code;
                                    return (
                                      <DropdownItem
                                        key={lang.code}
                                        onSelect={() => {
                                          updateSettings({
                                            voiceLang: lang.code as VoiceLanguageCode,
                                          });
                                          stopSpeaking();
                                          speakText(msg.content, lang.code as VoiceLanguageCode, {
                                            rate: settings.ttsRate,
                                            voiceUri: settings.ttsVoiceUri || undefined,
                                            onStart: () => setSpeakingIdx(idx),
                                            onEnd: () =>
                                              setSpeakingIdx((curr) => (curr === idx ? null : curr)),
                                            onNotice: (m) => toast.info(m),
                                          });
                                        }}
                                      >
                                        <span className="flex w-full items-center justify-between gap-3">
                                          <span className="font-medium">{lang.label}</span>
                                          {isSelectedLang && (
                                            <RiCheckLine className="size-3.5 shrink-0 text-accent-500" />
                                          )}
                                        </span>
                                      </DropdownItem>
                                    );
                                  })}
                                </DropdownGroup>
                                {speakingIdx === idx && (
                                  <>
                                    <DropdownDivider />
                                    <DropdownGroup label="Playback">
                                      <DropdownItem
                                        onSelect={() => {
                                          stopSpeaking();
                                          setSpeakingIdx(null);
                                        }}
                                      >
                                        <span className="flex items-center gap-2 text-status-rose-text">
                                          <VolumeX className="size-3.5" />
                                          Stop Playback
                                        </span>
                                      </DropdownItem>
                                    </DropdownGroup>
                                  </>
                                )}
                              </DropdownPopover>
                            </Dropdown>
                          </div>
                        </div>
                      )}
                </div>
              </motion.div>
              );
            })}
            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      {/* Sticky Bottom Floating Composer & Live Progress Dock (no backdrop-blur on wrapper so popovers aren't trapped) */}
      <div className="sticky bottom-0 z-10 flex shrink-0 flex-col gap-1.5 bg-background-full pt-1">
        {isLoadingModel && (
          <ProgressPanel
            progress={loadProgress}
            fallbackLabel={thinkingLabel}
            variant={thinkingVariant}
            stopLabel="Pause / Stop"
            onStop={() => void handleCancelLoading()}
          />
        )}

        {/* Pinned @ Knowledge Sources & Attached Files */}
        {(selectedSources.length > 0 || attachedFiles.length > 0) && (
          <div
            data-no-swipe="true"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-0.5 py-0.5"
          >
            {selectedSources.map((doc) => (
              <span
                key={`pinned-doc-${doc.id}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent-500/35 bg-accent-500/12 px-2.5 py-1 text-caption-1-medium text-accent-500"
              >
                <RiBookOpenLine className="size-3.5" />
                <span className="max-w-[140px] truncate">@{doc.title}</span>
                <button
                  type="button"
                  onClick={() => handleTogglePinSource(doc)}
                  aria-label={`Unpin ${doc.title}`}
                  className="text-accent-500/80 hover:text-accent-500"
                >
                  <RiCloseLine className="size-3.5" />
                </button>
              </span>
            ))}
            {attachedFiles.map((file, idx) => (
              <span
                key={`${file.name}-${idx}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-medium text-text-primary"
              >
                <RiFileTextLine className="size-3.5 text-accent-500" />
                <span className="max-w-[140px] truncate">{file.name}</span>
                {!file.savedToKb ? (
                  <button
                    type="button"
                    onClick={() => void handleSaveAttachmentToKb(idx)}
                    className="text-caption-2-semibold text-accent-500 hover:underline"
                    title="Save this file permanently to Knowledge Base"
                  >
                    Save to KB
                  </button>
                ) : (
                  <span className="text-caption-2-semibold text-emerald-500">Saved</span>
                )}
                <button
                  type="button"
                  onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-text-tertiary hover:text-status-rose-text"
                  title="Remove file"
                >
                  <RiCloseLine className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          ref={attachFileInputRef}
          type="file"
          multiple
          accept={ALL_SUPPORTED_DOCUMENT_ACCEPT}
          onChange={(e) => void handleAttachFiles(e)}
          className="hidden"
        />

        <input
          ref={cameraAttachRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void handleAttachFiles(e)}
          className="hidden"
        />

        <input
          ref={ggufInputRef}
          type="file"
          accept=".gguf"
          multiple
          onChange={handleGgufPick}
          className="hidden"
        />

        {/* ChatGPT / Claude Style 2-Tier Composer + Inline @ Mention Autocomplete */}
        <div ref={composerMenuRef} className="relative">
          {mentionFilter !== null && (
            <div
              {...sourcePickerSwipe}
              role="listbox"
              aria-label="Reference Knowledge Base Sources"
              className="absolute bottom-full left-0 z-40 mb-2 w-[min(94vw,420px)] max-h-[50dvh] overflow-y-auto overscroll-contain rounded-2xl border border-border-button-default bg-background-primary-default p-2.5 shadow-2xl"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-separator-border px-1.5 pb-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-caption-2-semibold uppercase tracking-wider text-text-tertiary">
                    Sources (@)
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseKnowledgeBase((v) => !v)}
                    className={cx(
                      'rounded-md border px-2 py-0.5 text-caption-2-semibold',
                      useKnowledgeBase
                        ? 'border-accent-500/40 bg-accent-500/12 text-accent-500'
                        : 'border-border-button-default text-text-tertiary'
                    )}
                  >
                    Auto RAG: {useKnowledgeBase ? 'ON' : 'OFF'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMentionFilter(null);
                    setShowSourcePicker(false);
                  }}
                  aria-label="Close sources picker"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary"
                >
                  <RiCloseLine className="size-4" />
                </button>
              </div>
              {filteredMentionDocs.length > 0 ? (
                <div className="space-y-1">
                  {filteredMentionDocs.map((doc) => {
                    const isPinned = selectedSources.some((s) => s.id === doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleTogglePinSource(doc, true)}
                        className={cx(
                          'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isPinned
                            ? 'bg-accent-500/12 text-text-primary'
                            : 'text-text-secondary hover:bg-background-secondary-default hover:text-text-primary'
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                            <RiFileTextLine className="size-3.5 shrink-0 text-accent-500" />
                            <span className="truncate">{doc.title}</span>
                          </div>
                          <p className="text-caption-2-regular text-text-tertiary">
                            {doc.fileType} · {doc.chunkCount} chunks
                          </p>
                        </div>
                        {isPinned ? (
                          <Chip variant="caption" color="purple">Pinned</Chip>
                        ) : (
                          <span className="shrink-0 text-caption-2-semibold text-accent-500">@ Cite</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2 px-2.5 py-3 text-caption-1-regular text-text-secondary">
                  <p>No matching documents in your Knowledge Base yet.</p>
                  {onOpenKnowledgeBase && (
                    <button
                      type="button"
                      onClick={() => {
                        setMentionFilter(null);
                        setShowSourcePicker(false);
                        onOpenKnowledgeBase();
                      }}
                      className="rounded-xl bg-accent-500/15 px-3 py-1.5 text-caption-1-semibold text-accent-500 hover:bg-accent-500/25"
                    >
                      Upload PDF / OCR / Word in Docs Studio →
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <ComposerLoader active={isLoadingModel || isGenerating} radius={22}>
            <form
              className="flex flex-col rounded-[22px] bg-transparent px-2.5 pt-2 pb-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
            >
              <textarea
                ref={textareaRef}
                dir={
                  /[\u0600-\u06FF]/.test(prompt) ||
                  settings.voiceLang.startsWith('ur') ||
                  settings.voiceLang.startsWith('ar')
                    ? 'auto'
                    : 'ltr'
                }
                lang={
                  /[\u0600-\u06FF]/.test(prompt) || settings.voiceLang.startsWith('ur')
                    ? 'ur'
                    : undefined
                }
                rows={1}
                value={prompt}
                onChange={(e) => handlePromptChange(e.target.value)}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={() => {
                  isComposingRef.current = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && (mentionFilter !== null || showSourcePicker)) {
                    e.preventDefault();
                    setMentionFilter(null);
                    setShowSourcePicker(false);
                    return;
                  }
                  // Send keys (persisted setting):
                  // - default: Enter sends, Shift+Enter = newline
                  // - ctrlEnterToSend ON: Ctrl/Cmd+Enter sends, plain Enter = newline
                  // IME guard: our own composition tracking is authoritative.
                  // `nativeEvent.isComposing` alone is NOT trusted — some IME
                  // stacks leave it stuck true after composition ends, which
                  // would silently swallow every Enter (the reported bug).
                  // keyCode 229 only counts while tracked as composing.
                  const composing = isComposingRef.current;
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !composing &&
                    (settings.ctrlEnterToSend ? e.ctrlKey || e.metaKey : true)
                  ) {
                    e.preventDefault();
                    if (modelMode === 'local-gguf' && ggufFiles.length === 0 && !wllamaRef.current) {
                      // handleSend would silently restore the prompt; surface
                      // why instead of making Enter look dead.
                      setErrorMsg('Choose a .gguf file first, or pick a built-in / Live API model below.');
                      return;
                    }
                    if (isLoadingModel || isGenerating) {
                      setStatus('Please wait for the current generation to finish — your message stays in the box.');
                      return;
                    }
                    void handleSend();
                  }
                }}
                disabled={isLoadingModel || isGenerating}
                placeholder={
                  isLoadingModel
                    ? 'Downloading / preparing local AI model...'
                    : settings.voiceLang.startsWith('ur')
                      ? `اردو یا انگریزی میں لکھیں یا بولیں (${compactModelName})...`
                      : `Message ${compactModelName} or attach PDF / OCR / speak...`
                }
                className={cx(
                  'max-h-[136px] min-h-[34px] w-full resize-none bg-transparent px-1.5 py-1 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none',
                  (/[\u0600-\u06FF]/.test(prompt) || settings.voiceLang.startsWith('ur')) &&
                    'font-urdu leading-[1.95]'
                )}
              />

              <div className="mt-1 flex items-center justify-between gap-1.5 border-t border-separator-border/60 pt-1.5">
                {/* Left Cluster: Mobile unified attach menu + Desktop direct buttons + Model Switcher */}
                <div className="flex min-w-0 items-center gap-1">
                  <div className="sm:hidden">
                    <Dropdown>
                      <DropdownTrigger
                        aria-label="Attach files, camera OCR, or knowledge sources"
                        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-primary hover:bg-background-secondary-hover"
                      >
                        <RiAttachment2 className="size-4" />
                      </DropdownTrigger>
                      <DropdownPopover aria-label="Attachments & Sources" placement="top start">
                        <DropdownItem onSelect={() => attachFileInputRef.current?.click()}>
                          <span>Attach PDF, Word, Excel, Image</span>
                        </DropdownItem>
                        <DropdownItem onSelect={() => cameraAttachRef.current?.click()}>
                          <span>Camera Scan (Urdu / English OCR)</span>
                        </DropdownItem>
                        <DropdownItem
                          onSelect={() => {
                            setShowSourcePicker(true);
                            setShowComposerDropdown(false);
                            setMentionFilter(null);
                          }}
                        >
                          <span>Pin Knowledge Sources (@ {selectedSources.length})</span>
                        </DropdownItem>
                        <DropdownItem onSelect={() => setUseKnowledgeBase((v) => !v)}>
                          <span>Auto Knowledge Grounding: {useKnowledgeBase ? 'ON' : 'OFF'}</span>
                        </DropdownItem>
                      </DropdownPopover>
                    </Dropdown>
                  </div>

                  <button
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() => attachFileInputRef.current?.click()}
                    title="Attach PDF, Word, Excel, Image OCR, CSV, Markdown, or code"
                    aria-label="Attach document or image for OCR"
                    className="hidden size-8.5 shrink-0 items-center justify-center rounded-xl text-text-secondary transition hover:bg-background-secondary-default hover:text-text-primary disabled:opacity-40 sm:inline-flex"
                  >
                    <RiAttachment2 className="size-4" />
                  </button>

                  <button
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() => cameraAttachRef.current?.click()}
                    title="Camera scan / Image OCR (English & Urdu)"
                    aria-label="Scan with camera for OCR"
                    className="hidden size-8.5 shrink-0 items-center justify-center rounded-xl text-text-secondary transition hover:bg-background-secondary-default hover:text-text-primary disabled:opacity-40 sm:inline-flex"
                  >
                    <Camera className="size-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowSourcePicker((v) => !v);
                      setShowComposerDropdown(false);
                      setMentionFilter(null);
                    }}
                    title="Mention / Pin Knowledge Base document (@)"
                    className={cx(
                      'hidden h-8 items-center gap-1 rounded-xl border px-2 text-caption-2-semibold transition sm:inline-flex',
                      selectedSources.length > 0 || showSourcePicker
                        ? 'border-accent-500/40 bg-accent-500/12 text-accent-500'
                        : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <RiBookOpenLine className="size-3.5" />
                    <span>
                      @{selectedSources.length > 0 ? ` ${selectedSources.length}` : ' Sources'}
                    </span>
                  </button>

                  {/* Model Switcher BottomSheet Trigger */}
                  <button
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() => {
                      setShowComposerDropdown((v) => !v);
                      setShowSourcePicker(false);
                    }}
                    aria-expanded={showComposerDropdown}
                    title="Switch AI model (Built-in, Dolphin Uncensored, or Local .gguf)"
                    className={cx(
                      'inline-flex h-9 sm:h-8 min-w-0 items-center gap-1 rounded-xl border px-2.5 sm:px-2 text-caption-1-semibold transition disabled:opacity-50',
                      showComposerDropdown
                        ? 'border-accent-500 bg-accent-500/12 text-accent-500'
                        : 'border-border-button-default bg-background-secondary-default text-text-primary hover:border-accent-500/50'
                    )}
                  >
                    {activeDolphinSpec && <Flame className="size-3.5 shrink-0 text-amber-500" />}
                    <span className="max-w-[116px] truncate sm:max-w-[175px]">
                      {compactModelName}
                    </span>
                    <ChevronDown className="size-3.5 shrink-0 text-text-secondary" />
                  </button>
                </div>

                {/* Right-Hand Thumb Zone: UR/EN + Mic + Send/Stop */}
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() =>
                      updateSettings({
                        voiceLang: settings.voiceLang.startsWith('ur') ? 'en-US' : 'ur-PK',
                      })
                    }
                    title="Switch Voice Language (Urdu ur-PK / English en-US)"
                    className="inline-flex h-9 sm:h-8 items-center rounded-xl border border-border-button-default bg-background-secondary-default px-2 text-caption-2-semibold text-text-secondary hover:text-text-primary"
                  >
                    {VOICE_LANGUAGES.find((v) => v.code === settings.voiceLang)?.shortLabel ?? 'UR'}
                  </button>

                  <button
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={handleToggleVoice}
                    title={`Voice input (${settings.voiceLang})`}
                    aria-label={isListeningVoice ? 'Stop voice dictation' : 'Start voice dictation'}
                    className={cx(
                      'inline-flex size-9 sm:size-8.5 shrink-0 items-center justify-center rounded-xl transition disabled:opacity-40',
                      isListeningVoice
                        ? 'animate-pulse bg-status-rose-background text-status-rose-text'
                        : 'border border-border-button-default bg-background-secondary-default text-text-primary hover:text-accent-500'
                    )}
                  >
                    {isListeningVoice ? <Square className="size-3.5 fill-current" /> : <Mic className="size-4" />}
                  </button>

                  {isGenerating ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      className="inline-flex h-9 sm:h-8.5 items-center gap-1 rounded-xl border border-status-rose-text/40 bg-status-rose-background px-2.5 text-caption-1-semibold text-status-rose-text hover:brightness-105"
                    >
                      <RiStopFill className="size-4" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isLoadingModel || !prompt.trim()}
                      aria-label="Send message"
                      className="inline-flex size-9 sm:size-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 text-text-white shadow-nav-selected transition hover:brightness-[1.06] disabled:opacity-40"
                    >
                      <RiArrowUpLine className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            </form>
          </ComposerLoader>
        </div>

        {(runtimeStats || status) && (
          <div className="flex items-center justify-between gap-2 px-2 text-caption-2-regular text-text-secondary">
            <span className="truncate">{runtimeStats || status}</span>
          </div>
        )}
      </div>

      {/* Dedicated Model Selection Bottom Sheet / Drawer (never shrunk or clipped, clear descriptions & Close X) */}
      <BottomSheet
        open={showComposerDropdown}
        onClose={() => setShowComposerDropdown(false)}
        title="Choose AI Model"
        subtitle="Select which AI runs your chat — Offline Browser, Local .gguf, or Live API"
      >
        <div className="space-y-4">
          {settings.localServer.enabled && (
            <section className="space-y-2">
              <div className="text-caption-2-semibold uppercase tracking-wider text-emerald-500">
                Connected Fast Server / Live Cloud API
              </div>
              <button
                type="button"
                disabled={isLoadingModel || isGenerating}
                onClick={() => {
                  void handleSelectMode('local-server');
                  setShowComposerDropdown(false);
                }}
                className={cx(
                  'flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors',
                  modelMode === 'local-server'
                    ? 'border-accent-500 bg-accent-500/12 text-text-primary'
                    : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-body-2-semibold text-text-primary">
                    <Server className="size-4 shrink-0 text-emerald-500" />
                    <span className="truncate">{settings.localServer.modelName || 'Live API Server'}</span>
                  </div>
                  <p className="text-caption-1-regular text-text-secondary">
                    Fastest option — streams from {settings.localServer.baseUrl}
                  </p>
                </div>
                <Chip variant="caption" color="lime">Live API</Chip>
              </button>
            </section>
          )}

          <section className="space-y-2">
            <div className="text-caption-2-semibold uppercase tracking-wider text-text-tertiary">
              1. Built-In Browser AI (Runs 100% Privately On-Device)
            </div>
            <div className="space-y-2">
              {(Object.keys(CHAT_MODELS) as ChatModelKey[]).map((key) => {
                const item = CHAT_MODELS[key];
                const selected = modelMode === key;
                const isWebGpuCached = Boolean(vault?.cachedWebLLMKeys.includes(key));
                const isCpuCached = Boolean(vault?.cachedOnnxKeys.includes(key));
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void handleSelectMode(key)}
                    className={cx(
                      'flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition-colors disabled:opacity-50',
                      selected
                        ? 'border-accent-500 bg-accent-500/15 text-text-primary'
                        : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-body-2-semibold text-text-primary">
                        <span>{item.label}</span>
                        <Chip variant="caption" color="soft">{item.params}</Chip>
                        {(isWebGpuCached || isCpuCached) && (
                          <Chip variant="caption" color="lime">Cached Offline</Chip>
                        )}
                      </div>
                      <p className="text-caption-1-regular text-text-secondary">
                        {item.recommendedFor} · {item.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-caption-2-semibold text-text-tertiary">{item.approxDownloadLabel}</span>
                      {selected && <RiCheckLine className="size-4 text-accent-500" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-caption-2-semibold uppercase tracking-wider text-amber-500">
                <Flame className="size-3.5" />
                2. Uncensored Dolphin 3.0 GGUF Models
              </span>
              <span className="text-caption-2-regular text-text-tertiary">Auto-Resume</span>
            </div>
            <div className="space-y-2">
              {(Object.keys(DOLPHIN_MODELS) as DolphinModelKey[]).map((key) => {
                const item = DOLPHIN_MODELS[key];
                const selected = modelMode === key;
                const isCached = vault ? findCachedDolphinInVault(vault, key) : cachedGgufUrls.includes(item.url);
                const partial = partialDownloads.find((p) => p.url === item.url);
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void handleSelectMode(key)}
                    className={cx(
                      'flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition-colors disabled:opacity-50',
                      selected
                        ? 'border-accent-500 bg-accent-500/15 text-text-primary'
                        : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-body-2-semibold text-text-primary">
                        <span>{item.shortLabel}</span>
                        {item.badge && <Chip variant="caption" color="yellow">{item.badge}</Chip>}
                        {isCached && <Chip variant="caption" color="lime">Cached</Chip>}
                        {partial && !isCached && (
                          <Chip variant="caption" color="blue">
                            {(partial.loadedBytes / (1024 * 1024)).toFixed(0)} MB saved
                          </Chip>
                        )}
                      </div>
                      <p className="text-caption-1-regular text-text-secondary">
                        {item.quant} · {item.recommendedFor} — {item.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-caption-2-semibold text-text-tertiary">{item.approxDownloadLabel}</span>
                      {selected && <RiCheckLine className="size-4 text-accent-500" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2 border-t border-separator-border pt-3">
            <div className="text-caption-2-semibold uppercase tracking-wider text-text-tertiary">
              3. Load Your Own .gguf File from Device
            </div>
            {vault && vault.folderFiles.length > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                <div className="text-caption-2-semibold text-emerald-500">
                  Saved in &ldquo;{vault.linkedFolderName}&rdquo; ({vault.folderFiles.length} GGUF)
                </div>
                {vault.folderFiles.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() => {
                      setShowComposerDropdown(false);
                      setGgufFiles([f.file]);
                      setModelMode('local-gguf');
                      void loadLocalGgufFiles([f.file], 'local-gguf');
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-left text-caption-1-medium text-text-primary hover:border-accent-500"
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="shrink-0 text-caption-2-semibold text-accent-500">
                      Load ({(f.sizeBytes / (1024 * 1024)).toFixed(0)} MB)
                    </span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              disabled={isLoadingModel || isGenerating}
              onClick={() => {
                setShowComposerDropdown(false);
                ggufInputRef.current?.click();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5 text-left hover:border-accent-500"
            >
              <span className="inline-flex items-center gap-2 text-body-2-semibold text-text-primary">
                <HardDrive className="size-4 text-accent-500" />
                Pick Local .gguf File from Phone / PC
              </span>
              <span className="text-caption-2-medium text-text-tertiary">100% Offline</span>
            </button>

            <div className="flex flex-wrap gap-2 pt-2">
              {!isReady && modelMode !== 'local-gguf' && (
                <button
                  type="button"
                  disabled={isLoadingModel || isGenerating}
                  onClick={() => {
                    setShowComposerDropdown(false);
                    void ensureModelLoaded(modelMode, enginePreference);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2.5 text-body-2-semibold text-text-white shadow-nav-selected disabled:opacity-50"
                >
                  <RiDownload2Line className="size-4" />
                  Load {compactModelName} Now
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowComposerDropdown(false);
                  setShowControlsSheet(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
              >
                <SlidersHorizontal className="size-4" />
                Tuning &amp; Vault
              </button>
            </div>
          </section>
        </div>
      </BottomSheet>

      {/* Dedicated Knowledge Base Sources Picker Sheet */}
      <BottomSheet
        open={showSourcePicker}
        onClose={() => setShowSourcePicker(false)}
        title="Knowledge Base Sources (@)"
        subtitle="Pin uploaded PDFs, OCR scans, or notes so AI cites them directly"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl border border-separator-border bg-background-secondary-default p-3">
            <div>
              <div className="text-body-2-semibold text-text-primary">Automatic Knowledge Grounding</div>
              <div className="text-caption-1-regular text-text-secondary">
                Matches uploaded docs automatically on every prompt
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUseKnowledgeBase((v) => !v)}
              className={cx(
                'rounded-xl border px-3 py-1.5 text-caption-1-semibold',
                useKnowledgeBase
                  ? 'border-accent-500/40 bg-accent-500/12 text-accent-500'
                  : 'border-border-button-default bg-background-primary-default text-text-secondary'
              )}
            >
              {useKnowledgeBase ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          {kbDocs.length > 0 ? (
            <div className="space-y-2">
              {kbDocs.map((doc) => {
                const isPinned = selectedSources.some((s) => s.id === doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => handleTogglePinSource(doc, false)}
                    className={cx(
                      'flex w-full items-center justify-between gap-2 rounded-2xl border p-3 text-left transition-colors',
                      isPinned
                        ? 'border-accent-500 bg-accent-500/12 text-text-primary'
                        : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                        <RiFileTextLine className="size-4 shrink-0 text-accent-500" />
                        <span className="truncate">{doc.title}</span>
                      </div>
                      <p className="text-caption-1-regular text-text-tertiary">
                        {doc.fileType} · {doc.chunkCount} chunks
                      </p>
                    </div>
                    {isPinned ? (
                      <Chip variant="caption" color="purple">Pinned</Chip>
                    ) : (
                      <span className="shrink-0 text-caption-1-semibold text-accent-500">+ Cite</span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-dashed border-border-button-default p-4 text-center">
              <p className="text-body-2-regular text-text-secondary">
                No documents uploaded yet. Upload PDFs, Word/Excel files, or camera scans first.
              </p>
              {onOpenKnowledgeBase && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSourcePicker(false);
                    onOpenKnowledgeBase();
                  }}
                  className="rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white shadow-nav-selected"
                >
                  Open Docs &amp; OCR Studio →
                </button>
              )}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Mini Context Window Budget Modal */}
      <Modal isOpen={showContextModal} onOpenChange={setShowContextModal} size="md">
        {({ close }) => (
          <>
            <ModalHeader
              title="Live Context Window & Token Budget"
              description={`${compactModelName} · Max window ${contextBudget.maxTokens.toLocaleString()} tokens`}
            />
            <ModalBody className="space-y-3">
              <ContextBudgetCard snapshot={contextBudget} runtimeLabel={compactModelName} />
              <p className="text-caption-1-regular text-text-secondary">
                Tip: On 16 GB PCs or mobile devices, smaller context windows (<code>1024</code>) and concise KB `@` citations keep local WASM generation 2–3x faster.
              </p>
            </ModalBody>
            <ModalFooter>
              <button
                type="button"
                onClick={close}
                className="rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white shadow-nav-selected"
              >
                Done
              </button>
            </ModalFooter>
          </>
        )}
      </Modal>

      {/* Responsive Bottom Sheet (Mobile) / Slide-over Panel (Desktop) */}
      <BottomSheet
        open={showControlsSheet}
        onClose={() => setShowControlsSheet(false)}
        title="Models & Studio Controls"
        subtitle={
          activeDolphinSpec
            ? `${activeDolphinSpec.label} · ${activeDolphinSpec.recommendedFor}`
            : activePresetSpec
              ? `${activePresetSpec.label} · ${activePresetSpec.recommendedFor}`
              : modelMode === 'local-server'
                ? `Live API (${settings.localServer.modelName})`
                : 'Local GGUF (wllama WebAssembly)'
        }
      >
        <Accordion variant="separated" allowsMultipleExpanded defaultExpandedKeys={['builtin']}>
          <AccordionItem
            id="builtin"
            title="Built-In Edge Models (WebGPU / CPU)"
            description="Auto-cached Hugging Face / MLC presets"
          >
          <div className="space-y-2">
            <p className="text-caption-1-regular text-text-secondary">
              Hardware profile: {capabilities?.webgpuAvailable ? `WebGPU · ${capabilities.gpuDescription}` : 'CPU/WebAssembly fallback'}
              {capabilities?.deviceMemoryGB ? ` · ~${capabilities.deviceMemoryGB} GB reported RAM` : ''}
              {` · ${capabilities?.cpuCores ?? '?'} CPU cores`}
              {capabilities?.maxBufferMB ? ` · GPU buffer ~${capabilities.maxBufferMB} MB` : ''}.
              Recommended: <strong className="text-text-primary">{capabilities ? CHAT_MODELS[capabilities.recommendedModel].label : '—'}</strong>.
              Vision/multimodal tasks use an attached image (OCR/camera) or a local vision GGUF/server model — text models below do not inspect images directly.
            </p>
            {/* Single-column list rows: the sheet is only ~440px wide, so a
                2-col grid crushed cards to 175px towers (user-picked bug). */}
            <div className="flex flex-col gap-2" role="radiogroup">
            {(Object.keys(CHAT_MODELS) as ChatModelKey[]).map((key) => {
              const item = CHAT_MODELS[key];
              const selected = modelMode === key;
              const isCachedGpu = Boolean(vault?.cachedWebLLMKeys.includes(key));
              const isCachedCpu = Boolean(vault?.cachedOnnxKeys.includes(key));
              const assessment = assessModelForDevice(item, capabilities);
              const isRecommended = capabilities?.recommendedModel === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isLoadingModel || isGenerating}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => void handleSelectMode(key)}
                  aria-describedby={`model-hw-${key}`}
                  className={cx(
                    'flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition-colors disabled:opacity-50',
                    selected
                      ? 'border-accent-500 bg-accent-500/15 text-text-primary'
                      : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary'
                  )}
                >
                  <span className="min-w-0 space-y-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-body-2-semibold text-text-primary">
                      {item.label}
                      <Chip variant="caption" color="soft">{item.params}</Chip>
                      <span className="capitalize">{item.tier}</span>
                      {isRecommended && <Chip variant="caption" color="lime">Recommended</Chip>}
                      {(isCachedGpu || isCachedCpu) && <Chip variant="caption" color="lime">Cached</Chip>}
                    </span>
                    <span className="block truncate text-caption-1-regular text-text-secondary">
                      {FRIENDLY_TAGS[key].shortName} · {item.contextTokens.toLocaleString()} ctx · ~{item.approximateMemoryMB} MB RAM · {item.license} · {item.capabilities.join(' · ')}
                    </span>
                    <span
                      id={`model-hw-${key}`}
                      className={cx(
                        'block truncate text-caption-2-medium',
                        assessment.status === 'recommended' && 'text-emerald-500',
                        assessment.status === 'not-recommended' && 'text-amber-500',
                        (assessment.status === 'compatible' || assessment.status === 'tight') && 'text-text-secondary'
                      )}
                      title={`${item.sourceLabel} — ${assessment.label} — ${assessment.estimatedPerformance}`}
                    >
                      {assessment.label} — {assessment.estimatedPerformance}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-caption-2-semibold text-text-tertiary">{item.approxDownloadLabel}</span>
                    {selected && <RiCheckLine className="size-4 text-accent-500" />}
                  </span>
                </button>
              );
            })}
            </div>
          </div>
          </AccordionItem>

          <AccordionItem
            id="dolphin"
            title="Uncensored All-in-One · Dolphin 3.0"
            description="Resumable auto-download GGUFs (0.5B–3B)"
          >
          <div className="grid grid-cols-1 gap-2">
            {(Object.keys(DOLPHIN_MODELS) as DolphinModelKey[]).map((key) => {
              const item = DOLPHIN_MODELS[key];
              const selected = modelMode === key;
              const isCached = vault ? findCachedDolphinInVault(vault, key) : cachedGgufUrls.includes(item.url);
              const assessment = assessModelForDevice(item, capabilities);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isLoadingModel || isGenerating}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => void handleSelectMode(key)}
                  aria-describedby={`model-hw-${key}`}
                  className={cx(
                    'flex flex-col items-start rounded-2xl border p-3 text-left shadow-xs transition-colors disabled:opacity-50',
                    selected
                      ? 'border-accent-500 bg-accent-500/15 text-text-primary'
                      : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary'
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-body-2-semibold text-text-primary">{item.label}</span>
                      <span className="rounded bg-background-primary-default px-1.5 py-0.5 text-caption-2-semibold capitalize text-text-secondary">
                        {item.tier}
                      </span>
                      {item.badge && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-caption-2-semibold text-amber-500">
                          {item.badge}
                        </span>
                      )}
                      {isCached && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-caption-2-semibold text-emerald-500">
                          Cached
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-caption-2-medium text-text-tertiary">
                      {item.approxDownloadLabel}
                    </span>
                  </div>
                  <span className="mt-0.5 text-caption-1-regular text-text-secondary">
                    {item.quant} · {item.recommendedFor} · {item.contextTokens.toLocaleString()} ctx · ~{item.approximateMemoryMB} MB RAM · {item.license}
                  </span>
                  <span className="text-caption-2-regular text-text-tertiary">
                    {item.capabilities.join(' · ')} · {item.sourceLabel}
                  </span>
                  <span
                    id={`model-hw-${key}`}
                    className={cx(
                      'text-caption-2-medium',
                      assessment.status === 'recommended' && 'text-emerald-500',
                      assessment.status === 'not-recommended' && 'text-amber-500',
                      (assessment.status === 'compatible' || assessment.status === 'tight') && 'text-text-secondary'
                    )}
                  >
                    {assessment.label} — {assessment.estimatedPerformance}
                  </span>
                </button>
              );
            })}
          </div>
          </AccordionItem>

          <AccordionItem
            id="localvault"
            title="Local .gguf & Persistent Disk Vault"
            description="Load any .gguf from your device or linked OS folder"
          >
          <div className="space-y-2.5">
          <button
            type="button"
            disabled={isLoadingModel || isGenerating}
            onClick={() => void handleSelectMode('local-gguf')}
            className={cx(
              'flex w-full flex-col items-start rounded-2xl border p-3 text-left transition-colors disabled:opacity-50',
              modelMode === 'local-gguf'
                ? 'border-accent-500 bg-accent-500/12 text-text-primary'
                : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary'
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                <RiHardDrive2Line className="size-4 text-accent-500" />
                Local .gguf (PC / Phone File)
              </span>
              <span className="text-caption-2-medium text-text-tertiary">100% Offline</span>
            </div>
            <span className="mt-0.5 text-caption-1-regular text-text-secondary">
              {ggufLoadedName ? `Selected: ${ggufLoadedName}` : 'Bring any quantized .gguf from disk'}
            </span>
          </button>

          {modelMode === 'local-gguf' && (
            <div className="rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5 space-y-2">
              <strong className="block text-body-2-semibold text-text-primary">
                {ggufFiles.length > 0
                  ? `${ggufFiles[0].name} (${(totalSelectedGgufBytes / (1024 * 1024)).toFixed(0)} MB)`
                  : 'Attach a .gguf file'}
              </strong>
              <p className="text-caption-1-regular text-text-secondary">
                Runs via wllama WebAssembly. Best with Q4_K_M / IQ4_XS GGUFs under ~1.5 GB.
              </p>
              {isLargeGguf && (
                <p className="text-caption-1-medium text-amber-500">
                  Warning: Files over ~1.8 GB may exceed browser tab memory limits.
                </p>
              )}
              <button
                type="button"
                disabled={isLoadingModel || isGenerating}
                onClick={() => ggufInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3.5 py-2 text-body-2-semibold text-text-white shadow-nav-selected hover:brightness-[1.06] disabled:opacity-50"
              >
                <RiFileUploadLine className="size-4" />
                {ggufFiles.length > 0 ? 'Change .gguf File' : 'Choose .gguf File'}
              </button>
            </div>
          )}

          {/* Device Model Vault Folder (Remembers .gguf files across sessions) */}
          <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption-1-semibold text-text-primary">
                Persistent Device Model Vault Folder
              </span>
              <Chip variant="caption" color={vault?.linkedFolderName ? 'lime' : 'soft'}>
                {vault?.linkedFolderName ? vault.linkedFolderName : 'Not Linked'}
              </Chip>
            </div>
            <p className="text-caption-2-regular text-text-secondary">
              Link a folder on your PC/Android once so LocalMind detects your downloaded `.gguf` files automatically across sessions without re-downloading.
            </p>
            {vault?.folderFiles && vault.folderFiles.length > 0 && (
              <div className="space-y-1 pt-1">
                {vault.folderFiles.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    disabled={isLoadingModel || isGenerating}
                    onClick={() => {
                      setShowControlsSheet(false);
                      setGgufFiles([f.file]);
                      setModelMode('local-gguf');
                      void loadLocalGgufFiles([f.file], 'local-gguf');
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-1.5 text-left text-caption-1-medium text-text-primary hover:border-accent-500"
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="shrink-0 text-caption-2-semibold text-accent-500">
                      Load ({(f.sizeBytes / (1024 * 1024)).toFixed(0)} MB)
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {vault?.folderPermissionNeeded ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await reconnectModelVaultFolder();
                    if (ok) {
                      toast.success('Vault folder reconnected');
                      await refreshPartialDownloads();
                    }
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent-500 px-3 py-1.5 text-caption-1-semibold text-white"
                >
                  Reconnect Vault Permission
                </button>
              ) : (
                isFolderVaultSupported() && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await linkModelVaultFolder();
                      if (res.ok) {
                        toast.success(`Linked "${res.name}" vault folder`);
                        await refreshPartialDownloads();
                      } else if (res.error) {
                        toast.error(res.error);
                      }
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-primary-hover"
                  >
                    {vault?.linkedFolderName ? 'Change Vault Folder' : 'Link Local Model Folder'}
                  </button>
                )
              )}
            </div>
          </div>
          </div>
          </AccordionItem>

        {/* 4. Resumable Partial Downloads */}
        {partialDownloads.length > 0 && (
          <AccordionItem
            id="partials"
            title={`Paused Downloads (${totalPartialSavedMB.toFixed(1)} MB saved)`}
            description="IndexedDB auto-resume ready"
          >
            <div className="space-y-2.5">
            <div className="space-y-2">
              {partialDownloads.slice(0, 4).map((item) => {
                const pct =
                  item.totalBytes > 0
                    ? Math.min(100, Math.round((item.loadedBytes / item.totalBytes) * 100))
                    : 0;
                return (
                  <div key={item.url} className="space-y-1">
                    <div className="flex items-center justify-between text-caption-1-regular text-text-secondary">
                      <span className="max-w-[200px] truncate">{item.fileName}</span>
                      <span>
                        {(item.loadedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                        {(item.totalBytes / (1024 * 1024)).toFixed(1)} MB ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-background-primary-default">
                      <div className="h-full rounded-full bg-accent-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {modelMode !== 'local-gguf' && !isLoadingModel && (
                <button
                  type="button"
                  onClick={() => {
                    setShowControlsSheet(false);
                    void ensureModelLoaded(modelMode, enginePreference);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3 py-2 text-caption-1-semibold text-text-white shadow-nav-selected"
                >
                  <Play className="size-3.5 fill-current" />
                  Resume Download
                </button>
              )}
              <button
                type="button"
                disabled={isLoadingModel}
                onClick={() => void handleClearPartialDownloads()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-caption-1-medium text-text-secondary hover:text-text-primary disabled:opacity-50"
              >
                <RiDeleteBinLine className="size-3.5" />
                Discard Partial
              </button>
            </div>
            </div>
          </AccordionItem>
        )}

          <AccordionItem
            id="engine"
            title="Context Budget, Engine & Behavior"
            description="Knowledge grounding, backend engine, indicator & creativity"
          >
            <div className="space-y-3">
              <ContextBudgetCard snapshot={contextBudget} runtimeLabel={compactModelName} />
              <div className="space-y-3 rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5">
          <h3 className="text-caption-1-semibold uppercase tracking-wide text-text-secondary">
            Engine &amp; Knowledge Grounding
          </h3>

          <label className="flex items-center justify-between gap-2 text-caption-1-medium text-text-primary">
            <span>Include Knowledge Base ({knowledgeDocCount} docs)</span>
            <input
              type="checkbox"
              checked={useKnowledgeBase}
              onChange={(e) => setUseKnowledgeBase(e.target.checked)}
              className="size-4 accent-accent-500"
            />
          </label>

          <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
            Processing Engine (Built-In Models)
            <select
              value={enginePreference}
              disabled={isLoadingModel || isGenerating || !isChatModelKey(modelMode)}
              onChange={(e) => {
                setEnginePreference(e.target.value as EnginePreference);
                void teardownEngines();
              }}
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            >
              <option value="auto">Automatic (GPU first, CPU fallback)</option>
              <option value="webgpu">GPU Only (WebLLM)</option>
              <option value="wasm">CPU Only (Transformers.js WASM)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
            Thinking Indicator Style
            <select
              value={thinkingVariant}
              onChange={(e) => setThinkingVariant(e.target.value as AgentThinkingVariant)}
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            >
              <option value="wave">Dot Wave (Default)</option>
              <option value="spin">Orbiting Dots</option>
              <option value="stars">Twinkling Stars</option>
              <option value="infinity">Infinity Comet</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
            Creativity (Temperature: {temperature.toFixed(1)})
            <input
              type="range"
              min="0"
              max="1.2"
              step="0.1"
              value={temperature}
              onChange={(e) => setTemperature(Number.parseFloat(e.target.value))}
              className="mt-1 accent-accent-500"
            />
          </label>
              </div>
            </div>
          </AccordionItem>
        </Accordion>

        {/* 6. Actions */}
        <section className="space-y-2">
          <h3 className="text-caption-1-semibold uppercase tracking-wide text-text-secondary">
            Model &amp; Thread Actions
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {!isReady && modelMode !== 'local-gguf' && (
              <button
                type="button"
                disabled={isLoadingModel || isGenerating}
                onClick={() => {
                  setShowControlsSheet(false);
                  void ensureModelLoaded(modelMode, enginePreference);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
              >
                <RiDownload2Line className="size-4 text-accent-500" />
                {partialDownloads.length > 0 ? 'Resume Download' : 'Download / Pre-load'}
              </button>
            )}

            {isReady && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  void handleUnloadModel();
                  setShowControlsSheet(false);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-status-rose-text/35 bg-status-rose-background px-3 py-2.5 text-caption-1-semibold text-status-rose-text hover:brightness-105"
              >
                <RiShutDownLine className="size-4" />
                Unload Model (Free RAM)
              </button>
            )}

            {canClearSelectedCache && (
              <button
                type="button"
                disabled={isLoadingModel || isGenerating}
                onClick={() => void handleClearCache()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-medium text-text-secondary hover:text-text-primary"
              >
                <RiDeleteBinLine className="size-4" />
                Clear Offline Cache
              </button>
            )}

            {messages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleShareTranscript()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-medium text-text-primary hover:bg-background-secondary-hover"
                >
                  {sharedTranscript ? (
                    <>
                      <RiCheckLine className="size-4 text-emerald-500" />
                      Copied Transcript
                    </>
                  ) : (
                    <>
                      <RiShareLine className="size-4" />
                      Copy Transcript
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-medium text-text-primary hover:bg-background-secondary-hover"
                >
                  <RiDownload2Line className="size-4" />
                  Export Markdown
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => {
                onNewChat();
                setShowControlsSheet(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-medium text-text-primary hover:bg-background-secondary-hover"
            >
              <RiRestartLine className="size-4" />
              New Chat Thread
            </button>
          </div>

          {runtimeStats && (
            <p className="pt-1 text-caption-2-regular text-text-tertiary">{runtimeStats}</p>
          )}
        </section>
      </BottomSheet>
    </div>
  );
}
