import { Component, Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  RiAddLine,
  RiBookOpenLine,
  RiChat3Line,
  RiCloseLine,
  RiCommandLine,
  RiCpuLine,
  RiDeleteBinLine,
  RiKey2Line,
  RiLock2Line,
  RiLogoutBoxRLine,
  RiMenuLine,
  RiNotification3Line,
  RiPulseLine,
  RiPushpinLine,
  RiSearchLine,
  RiSettings4Line,
  RiSideBarLine,
  RiSmartphoneLine,
  RiSparkling2Line,
  RiUser3Line,
} from '@remixicon/react';
import { AppSettingsProvider, useAppSettings } from '@/app/AppSettingsContext';
import { GlobalCommandPalette } from '@/components/application/enterprise/GlobalCommandPalette';
import { ResourceMonitorBar } from '@/components/application/enterprise/ResourceMonitorBar';
import { StageBenchmarkBars } from '@/components/application/enterprise/StageBenchmarkBars';
import {
  NotificationCenter,
  type NotificationCenterItem,
} from '@/components/application/notification-center/notification-center';
import { Chip } from '@/components/base/badges/chip';
import { Spinner } from '@/components/base/spinner/spinner';
import { Drawer, DrawerBody, DrawerHeader } from '@/components/base/drawer/drawer';
import { Kbd } from '@/components/base/kbd/kbd';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { DirectionProvider as BoardUiDirectionProvider } from '@/components/foundations/direction/direction';
import { AuthScreen, lockCurrentSession, LockScreenOverlay } from '@/features/auth/AuthGate';
import ChatStudio from '@/features/chat/ChatStudio';
// Lazy sections: Chat is the default landing (eager); Search/Docs/Settings
// load on first visit so the initial bundle stays small. Each stays inside
// its SectionErrorBoundary, which also catches chunk-load failures.
const KnowledgeBaseView = lazy(() => import('@/features/knowledge/KnowledgeBaseView'));
const SemanticSearchView = lazy(() => import('@/features/search/SemanticSearchView'));
const SettingsHubView = lazy(() => import('@/features/settings/SettingsHubView'));

function SectionLoadingFallback() {
  return (
    <div className="m-auto flex max-w-sm flex-col items-center gap-2 p-6 text-center">
      <Spinner size="md" className="text-accent-500" />
      <p className="text-caption-1-medium text-text-secondary">Loading section…</p>
    </div>
  );
}
import {
  detectDeviceCapabilities,
  readJSHeapStats,
  type ActiveEngineBackend,
  type DeviceCapabilities,
} from '@/services/ai/models';
import {
  getAuthSession,
  signOutSession,
  updateSessionPin,
  type AuthSession,
} from '@/services/auth/authService';
import {
  createThread,
  db,
  deleteThread,
  listThreads,
  toggleThreadPin,
  type ChatThread,
} from '@/services/db/database';
import {
  detectPluginRuntimeMode,
  notifyHostErp,
  subscribeHostErpMessages,
  type PluginSection,
} from '@/services/plugin/erpBridge';
import {
  applyWaitingServiceWorkerUpdate,
  triggerNativePwaInstall,
  usePwaStatus,
} from '@/services/pwa/installManager';
import { useSwipe } from '@/shared/hooks/useSwipe';
import { DirectionProvider } from '@/shared/ui/boardui/direction';
import { toast, Toaster } from '@/shared/ui/boardui/toast';
import { applyTheme, ThemeToggle } from '@/shared/ui/theme-toggle';
import { cx } from '@/utils/cx';

type ActiveSection = PluginSection;

class SectionErrorBoundary extends Component<
  { sectionName: string; children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { sectionName: string; children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: unknown) {
    return {
      hasError: true,
      message: err instanceof Error ? err.message : String(err),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="m-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border-button-default bg-background-primary-default p-6 text-center shadow-card">
          <p className="text-headline-semibold text-text-primary">
            {this.props.sectionName} encountered a rendering issue
          </p>
          <p className="text-body-2-regular text-text-secondary break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white shadow-nav-selected"
          >
            Reload Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function WorkspaceContent() {
  const { settings, updateSettings } = useAppSettings();
  const [pluginRuntime] = useState(() => detectPluginRuntimeMode());
  const pwa = usePwaStatus();
  const [installHelpOpen, setInstallHelpOpen] = useState(false);

  const [session, setSession] = useState<AuthSession | null>(() => getAuthSession());
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);

  const [section, setSection] = useState<ActiveSection>(() => {
    const urlTab =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null;
    if (urlTab === 'chat' || urlTab === 'search' || urlTab === 'knowledge' || urlTab === 'settings') {
      return urlTab;
    }
    if (pluginRuntime.isEmbedded) return pluginRuntime.initialSection;
    const saved = localStorage.getItem('browser_ai_active_section');
    if (saved === 'chat' || saved === 'search' || saved === 'knowledge' || saved === 'settings') {
      return saved;
    }
    // Migrate legacy tab keys from earlier builds cleanly
    if (saved === 'setup' || saved === 'hardware') return 'settings';
    return 'chat';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('browser_ai_sidebar_collapsed') === 'true'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [heapStats, setHeapStats] = useState<{ usedMB: number | null; limitMB: number | null }>({
    usedMB: null,
    limitMB: null,
  });
  const [ragContext, setRagContext] = useState<string | null>(null);

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('localmind-default');
  const [threadSearch, setThreadSearch] = useState('');
  const [knowledgeDocCount, setKnowledgeDocCount] = useState(0);

  const [engineBadge, setEngineBadge] = useState<{
    ready: boolean;
    backend: ActiveEngineBackend | null;
    label: string;
    gpuInferenceActive?: boolean;
  }>({ ready: false, backend: null, label: 'Idle', gpuInferenceActive: false });

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [runtimeDrawerOpen, setRuntimeDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationCenterItem[]>(() => [
    {
      id: 'boot-ready',
      category: 'system',
      group: 'Session',
      title: 'LocalMind Studio Initialized',
      description: 'Offline IndexedDB vault, Intent Router & Service Worker active.',
      timestamp: 'Now',
      status: 'information',
      unread: false,
    },
  ]);

  useEffect(() => {
    const syncVv = () => {
      const h = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty('--visual-viewport-height', `${Math.round(h)}px`);
    };
    syncVv();
    window.visualViewport?.addEventListener('resize', syncVv);
    window.addEventListener('resize', syncVv);
    return () => {
      window.visualViewport?.removeEventListener('resize', syncVv);
      window.removeEventListener('resize', syncVv);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    const onNotify = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<NotificationCenterItem>>).detail;
      const title = detail?.title;
      if (!title) return;
      setNotifications((prev) => [
        {
          id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: detail.category ?? 'activity',
          group: detail.group ?? 'Today',
          title,
          description: detail.description ?? '',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: detail.status ?? 'information',
          unread: true,
        },
        ...prev.slice(0, 24),
      ]);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('localmind:notify', onNotify);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('localmind:notify', onNotify);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('browser_ai_active_section', section);
  }, [section]);

  useEffect(() => {
    localStorage.setItem('browser_ai_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const refreshDiagnostics = useCallback(async () => {
    const detected = await detectDeviceCapabilities();
    setCapabilities(detected);
    setHeapStats(readJSHeapStats());
  }, []);

  const refreshThreads = useCallback(async () => {
    try {
      const list = await listThreads();
      if (list.length === 0) {
        const first = await createThread('New Chat');
        setThreads([first]);
        setActiveThreadId(first.id);
        return;
      }
      setThreads(list);
      setActiveThreadId((curr) =>
        curr && list.some((t) => t.id === curr) ? curr : list[0].id
      );
    } catch {
      // Fallback keeps ChatStudio mounted on installed mobile PWAs even if IDB stalls
      setActiveThreadId((curr) => curr || 'localmind-default');
    }
  }, []);

  const refreshKnowledgeCount = useCallback(async () => {
    const count = await db.knowledgeDocs.count();
    setKnowledgeDocCount(count);
  }, []);

  useEffect(() => {
    void refreshDiagnostics();
    void refreshThreads();
    void refreshKnowledgeCount();
    // Real-time heap sampling: rAF-throttled (~1 update/frame max, skipped
    // while tab hidden) instead of the old 4s poll — SysMon now tracks the
    // live JS heap with no polling lag. Battery cost is negligible: one
    // performance.memory read per frame-batch, paused when hidden.
    let rafId = 0;
    let lastSample = 0;
    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden || now - lastSample < 250) return;
      lastSample = now;
      setHeapStats(readJSHeapStats());
    };
    rafId = window.requestAnimationFrame(tick);
    const onVisibility = () => {
      if (!document.hidden) setHeapStats(readJSHeapStats());
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshDiagnostics, refreshKnowledgeCount, refreshThreads]);

  // Subscribe to optional Host ERP postMessage events when embedded
  useEffect(() => {
    if (pluginRuntime.isEmbedded) {
      notifyHostErp('READY', { standalone: false });
    }
    return subscribeHostErpMessages(pluginRuntime.hostOrigin, (msg) => {
      if (msg.type === 'LOCALMIND_CONTEXT_PUSH' && msg.context) {
        setRagContext(msg.context);
        setSection('chat');
        toast.info('Context received from ERP');
      } else if (msg.type === 'LOCALMIND_OPEN_TAB' && msg.section) {
        setSection(msg.section);
      } else if (msg.type === 'LOCALMIND_ASK' && msg.prompt) {
        setRagContext((prev) => prev ?? null);
        setSection('chat');
      }
    });
  }, [pluginRuntime.hostOrigin, pluginRuntime.isEmbedded]);

  // Right-Handed toggle mirrors swipe gestures: OFF = swipe-right opens left
  // drawer; ON = swipe-left opens right drawer (thumb zone on the right).
  const mainSwipeHandlers = useSwipe({
    disabled: mobileMenuOpen,
    threshold: 58,
    onSwipeRight: () => {
      if (window.innerWidth < 1024 && !settings.oneHandedRight) {
        setMobileMenuOpen(true);
      }
    },
    onSwipeLeft: () => {
      if (window.innerWidth < 1024 && settings.oneHandedRight) {
        setMobileMenuOpen(true);
      }
    },
  });

  const drawerSwipeHandlers = useSwipe({
    disabled: !mobileMenuOpen,
    threshold: 44,
    onSwipeLeft: settings.oneHandedRight ? undefined : () => setMobileMenuOpen(false),
    onSwipeRight: settings.oneHandedRight ? () => setMobileMenuOpen(false) : undefined,
  });

  const bottomNavSwipeHandlers = useSwipe({
    threshold: 40,
    onSwipeLeft: () => {
      const order: ActiveSection[] = ['chat', 'search', 'knowledge', 'settings'];
      const next = order[(order.indexOf(section) + 1) % order.length];
      setSection(next);
    },
    onSwipeRight: () => {
      const order: ActiveSection[] = ['chat', 'search', 'knowledge', 'settings'];
      const prev = order[(order.indexOf(section) - 1 + order.length) % order.length];
      setSection(prev);
    },
  });

  if (!session) {
    return <AuthScreen onSessionChange={(s) => setSession(s)} />;
  }

  const handleNewChat = async () => {
    const created = await createThread('New Chat');
    await refreshThreads();
    setActiveThreadId(created.id);
    setSection('chat');
    setMobileMenuOpen(false);
  };

  const handleDeleteThread = async (id: string) => {
    await deleteThread(id);
    await refreshThreads();
  };

  const handleSendSearchToChat = async (summary: string) => {
    setRagContext(summary);
    if (!activeThreadId) {
      const t = await createThread('Catalog Inquiry');
      setActiveThreadId(t.id);
      await refreshThreads();
    }
    setSection('chat');
  };

  const handleLock = () => {
    const locked = lockCurrentSession();
    if (locked) setSession(locked);
    setMobileMenuOpen(false);
  };

  const handleInstallApp = async () => {
    // Native installation first. The contextual guide opens only when the
    // browser has not provided a prompt (iOS, insecure origin, cooldown,
    // already-dismissed prompt, or unsupported browser) — never as a
    // substitute while a real prompt is available.
    const outcome = await triggerNativePwaInstall();
    if (outcome === 'accepted') {
      toast.success('LocalMind installed as App!');
    } else if (outcome === 'dismissed') {
      toast.info('Install postponed', {
        description: 'You can install later from the same button when Chrome/Edge offers it again.',
      });
    } else if (outcome === 'unavailable') {
      setInstallHelpOpen(true);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateSessionPin(pinInput);
    if (res.ok && res.session) {
      setSession(res.session);
      setPinInput('');
      setPinMsg('Quick PIN updated!');
      window.setTimeout(() => {
        setPinMsg(null);
        setShowPinEditor(false);
      }, 1000);
    } else {
      setPinMsg(res.error ?? 'Invalid PIN.');
    }
  };

  const activeThread = threads.find((t) => t.id === activeThreadId);
  const filteredThreads = threads.filter((t) =>
    t.title.toLowerCase().includes(threadSearch.trim().toLowerCase())
  );

  const navItems: Array<{
    id: ActiveSection;
    label: string;
    shortLabel: string;
    icon: typeof RiChat3Line;
  }> = [
    { id: 'chat', label: 'AI Chat Studio', shortLabel: 'Chat', icon: RiChat3Line },
    { id: 'search', label: 'Smart Search', shortLabel: 'Search', icon: RiSearchLine },
    { id: 'knowledge', label: 'Docs & OCR', shortLabel: 'Docs', icon: RiBookOpenLine },
    { id: 'settings', label: 'Settings & Setup', shortLabel: 'Settings', icon: RiSettings4Line },
  ];

  const showInstallPill = !pwa.isStandalone;

  const sidebarContent = (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* Brand + Collapse */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 text-text-white shadow-nav-selected">
            <RiSparkling2Line className="size-4" />
          </span>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-body-semibold text-text-primary">
                {settings.brandName || 'LocalMind AI'}
              </div>
              <div className="truncate text-caption-2-medium text-text-secondary">
                {pluginRuntime.isEmbedded ? 'ERP Copilot Plugin' : 'Standalone · Voice · OCR'}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-text-secondary hover:bg-background-secondary-default hover:text-text-primary lg:inline-flex"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <RiSideBarLine className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation drawer"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-primary hover:bg-background-secondary-hover lg:hidden"
          >
            <RiCloseLine className="size-5" />
          </button>
        </div>
      </div>

      {/* New Chat Button */}
      <button
        type="button"
        onClick={() => void handleNewChat()}
        className={cx(
          'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 py-2 text-body-2-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06]',
          sidebarCollapsed ? 'px-2' : 'px-3'
        )}
      >
        <RiAddLine className="size-4 shrink-0" />
        {!sidebarCollapsed && <span>New Chat</span>}
      </button>

      {/* Mobile Quick Utilities inside Drawer (keeps Mobile Header spacious & non-overlapping) */}
      <div className="grid grid-cols-2 gap-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setPaletteOpen(true);
          }}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
        >
          <RiSearchLine className="size-4 text-accent-500" />
          <span>Search</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setRuntimeDrawerOpen(true);
          }}
          className="relative inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
        >
          <RiNotification3Line className="size-4 text-accent-500" />
          <span>Telemetry</span>
          {notifications.some((n) => n.unread) && (
            <span className="size-2 rounded-full bg-accent-500" />
          )}
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-pressed={active}
              onClick={() => {
                setSection(item.id);
                setMobileMenuOpen(false);
              }}
              title={item.label}
              className={cx(
                'relative flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-body-2-semibold transition-colors duration-150',
                active
                  ? 'border border-accent-500/45 bg-accent-500/15 text-text-primary shadow-xs'
                  : 'border border-transparent text-text-secondary hover:bg-background-secondary-default/70 hover:text-text-primary',
                sidebarCollapsed && 'justify-center px-2'
              )}
            >
              {active && (
                <span aria-hidden className="absolute inset-y-2 start-0 w-1 rounded-full bg-accent-500" />
              )}
              <Icon className={cx('size-4 shrink-0', active && 'text-accent-500')} />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              {active && !sidebarCollapsed && (
                <span className="ms-auto size-1.5 shrink-0 rounded-full bg-accent-500" aria-hidden />
              )}
            </button>
          );
        })}
      </nav>

      {/* Persistent Thread History */}
      {!sidebarCollapsed && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 border-t border-separator-border pt-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-caption-2-semibold uppercase tracking-wider text-text-secondary">
              Recent Chats
            </span>
            <span className="text-caption-2-semibold text-text-secondary">{threads.length}</span>
          </div>

          <input
            type="text"
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
            placeholder="Filter threads..."
            className="min-h-[38px] rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-body-2-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
          />

          <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
            {filteredThreads.map((t) => {
              const isCurrent = t.id === activeThreadId && section === 'chat';
              return (
                <div
                  key={t.id}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={cx(
                    'group relative flex min-h-[38px] items-center justify-between gap-1 rounded-xl border px-2.5 py-1.5 ps-3 text-body-2-medium transition-colors',
                    isCurrent
                      ? 'border-accent-500/45 bg-accent-500/15 font-semibold text-text-primary shadow-xs'
                      : 'border-transparent text-text-secondary hover:bg-background-secondary-default hover:text-text-primary'
                  )}
                >
                  {isCurrent && (
                    <span aria-hidden className="absolute inset-y-1.5 start-0 w-1 rounded-full bg-accent-500" />
                  )}
                  <button
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => {
                      setActiveThreadId(t.id);
                      setSection('chat');
                      setMobileMenuOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {t.pinned && <RiPushpinLine className="size-3.5 shrink-0 text-accent-500" />}
                    <span className="truncate">{t.title}</span>
                    {isCurrent && (
                      <span className="shrink-0 rounded bg-accent-500 px-1 py-px text-[10px] font-bold leading-tight text-white">
                        OPEN
                      </span>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-80 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                    <button
                      type="button"
                      title={t.pinned ? 'Unpin' : 'Pin chat'}
                      onClick={() => void toggleThreadPin(t.id).then(refreshThreads)}
                      className="rounded p-1 text-text-secondary hover:text-text-primary"
                    >
                      <RiPushpinLine className="size-3.5" />
                    </button>
                    {threads.length > 1 && (
                      <button
                        type="button"
                        title="Delete chat"
                        onClick={() => void handleDeleteThread(t.id)}
                        className="rounded p-1 text-text-secondary hover:text-red-500"
                      >
                        <RiDeleteBinLine className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer: Compact Account & Theme */}
      <div className="mt-auto flex flex-col gap-2 border-t border-separator-border pt-3">
        {!sidebarCollapsed && showInstallPill && (
          <button
            type="button"
            onClick={() => void handleInstallApp()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-accent-500/40 bg-accent-500/12 px-2.5 py-2 text-caption-1-semibold text-accent-500 hover:bg-accent-500/20 lg:hidden"
          >
            <RiSmartphoneLine className="size-4" />
            <span>Install Native App</span>
          </button>
        )}

        {!sidebarCollapsed && (
          <div className="rounded-xl border border-separator-border bg-background-secondary-default p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-500/15 text-accent-500">
                  <RiUser3Line className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-caption-1-semibold text-text-primary">
                    {session.name}
                  </div>
                  <div className="truncate text-caption-2-medium text-text-secondary">
                    {session.isDemo ? 'Demo Account' : session.role}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowPinEditor((v) => !v)}
                  title="Set Quick Unlock PIN"
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
                >
                  <RiKey2Line className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={handleLock}
                  title="Lock Screen"
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
                >
                  <RiLock2Line className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    signOutSession();
                    setSession(null);
                  }}
                  title="Sign Out"
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-background-primary-hover hover:text-red-500"
                >
                  <RiLogoutBoxRLine className="size-4" />
                </button>
              </div>
            </div>

            {showPinEditor && (
              <form onSubmit={(e) => void handleSavePin(e)} className="mt-2 flex flex-col gap-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    required
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="4–6 digit PIN"
                    className="min-w-0 flex-1 rounded-lg border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-1-regular text-text-primary outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-accent-500 px-2.5 py-1 text-caption-1-semibold text-text-white"
                  >
                    Save
                  </button>
                </div>
                {pinMsg && <span className="text-caption-2-medium text-text-secondary">{pinMsg}</span>}
              </form>
            )}
          </div>
        )}

        <div className={cx('flex items-center gap-1', sidebarCollapsed ? 'flex-col' : 'justify-between')}>
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={handleLock}
              title="Lock Screen"
              className="rounded-xl border border-border-button-default bg-background-primary-default p-2 text-text-secondary hover:text-text-primary"
            >
              <RiLock2Line className="size-4" />
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-secondary">
              <span
                className={cx(
                  'size-2 rounded-full',
                  engineBadge.ready ? 'bg-emerald-500' : capabilities?.webgpuAvailable ? 'bg-accent-500' : 'bg-amber-500'
                )}
              />
              {engineBadge.ready ? engineBadge.label : 'Theme'}
            </span>
          )}
          <ThemeToggle className={sidebarCollapsed ? 'px-2' : ''} />
        </div>
      </div>
    </div>
  );

  const unreadNotificationsCount = notifications.filter((n) => n.unread).length;

  return (
    <div className="pt-safe flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-background-full p-2 sm:p-3 lg:flex-row lg:gap-3">
      <LockScreenOverlay session={session} onSessionChange={(s) => setSession(s)} />

      <GlobalCommandPalette
        isOpen={paletteOpen}
        onOpenChange={(open) => {
          setPaletteOpen(open);
          if (open) {
            setRuntimeDrawerOpen(false);
            setInstallHelpOpen(false);
            setMobileMenuOpen(false);
          }
        }}
        threads={threads}
        showInstallApp={showInstallPill}
        onNavigate={(target) => {
          setSection(target);
          setMobileMenuOpen(false);
        }}
        onSelectThread={(tid) => {
          setActiveThreadId(tid);
          setSection('chat');
          setMobileMenuOpen(false);
        }}
        onNewChat={() => void handleNewChat()}
        onToggleTheme={() => {
          const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
          applyTheme(next);
        }}
        onOpenRuntimeDrawer={() => {
          setPaletteOpen(false);
          setRuntimeDrawerOpen(true);
        }}
        onInstallApp={() => {
          setPaletteOpen(false);
          void handleInstallApp();
        }}
      />

      {/* PWA Install Diagnostic & Instructions Modal (when native browser prompt isn't surfaced automatically) */}
      <Modal isOpen={installHelpOpen} onOpenChange={setInstallHelpOpen} size="md">
        {({ close }) => (
          <>
            <ModalHeader
              title={`Install ${settings.brandName || 'LocalMind AI'} as Native App`}
              description={`Screen: ${pwa.viewportClass.toUpperCase()} (${pwa.platform.toUpperCase()}) · SW ${pwa.swRegistered ? 'Active' : 'Registering'}`}
            />
            <ModalBody className="space-y-3 text-body-2-regular text-text-secondary">
              <div className="flex flex-wrap gap-1.5">
                <Chip
                  variant="caption"
                  color={
                    pwa.installState === 'installed' || pwa.installState === 'installable'
                      ? 'lime'
                      : pwa.installState === 'insecure-origin'
                        ? 'rose'
                        : 'blue'
                  }
                >
                  {pwa.installStateLabel}
                </Chip>
                <Chip variant="caption" color={pwa.isSecureContext ? 'lime' : 'rose'}>
                  {pwa.isSecureContext ? 'Secure Origin (HTTPS/Localhost)' : 'Insecure HTTP Origin'}
                </Chip>
                <Chip variant="caption" color={pwa.swRegistered ? 'lime' : 'yellow'}>
                  {pwa.swRegistered ? 'Service Worker Ready' : 'Waiting for SW'}
                </Chip>
                {pwa.swUpdateWaiting && (
                  <Chip variant="caption" color="yellow">
                    App update waiting
                  </Chip>
                )}
              </div>

              {!pwa.isSecureContext ? (
                <p className="text-text-primary">
                  Browsers block PWA installation on plain <code>http://192.168.x.x</code> IP addresses. Deploy to HTTPS (Netlify, Vercel, or PHP host with SSL) or open on <code>http://localhost:5173</code> / <code>http://127.0.0.1:5173</code>.
                </p>
              ) : pwa.platform === 'ios' ? (
                <ol className="list-decimal space-y-1.5 ps-5 text-text-primary">
                  <li>Open this page in Safari on iPhone or iPad.</li>
                  <li>Tap the <strong>Share (⎋)</strong> button at the bottom bar.</li>
                  <li>Scroll and tap <strong>Add to Home Screen</strong>.</li>
                </ol>
              ) : (
                <ol className="list-decimal space-y-1.5 ps-5 text-text-primary">
                  <li>
                    On <strong>Chrome / Edge Desktop</strong>: look for the <strong>Install icon (⊕)</strong> on the right side of the address bar, or open menu <strong>⋮ → Cast, save, and share → Install page as app...</strong>
                  </li>
                  <li>
                    On <strong>Android Chrome / Edge</strong>: tap menu <strong>⋮ → Install app</strong> (or <em>Add to Home screen</em>).
                  </li>
                  <li>
                    If Chrome does not show it immediately on desktop dev reload, refresh once so the Service Worker controls this tab.
                  </li>
                </ol>
              )}
            </ModalBody>
            <ModalFooter>
              <button
                type="button"
                onClick={close}
                aria-label="Close installation guide"
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
              >
                Close guide
              </button>
              {pwa.swUpdateWaiting && (
                <button
                  type="button"
                  onClick={() => {
                    void applyWaitingServiceWorkerUpdate().then((applied) => {
                      if (applied) window.location.reload();
                    });
                  }}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-2 text-caption-1-semibold text-amber-600 hover:bg-amber-500/20"
                >
                  Apply waiting update
                </button>
              )}
              {pwa.installState === 'installable' && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    void handleInstallApp();
                  }}
                  className="rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white shadow-nav-selected"
                >
                  Install now
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  close();
                  setSection('settings');
                }}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
              >
                Open PWA &amp; Deploy Settings
              </button>
            </ModalFooter>
          </>
        )}
      </Modal>

      <Drawer
        isOpen={runtimeDrawerOpen}
        onOpenChange={(open) => {
          setRuntimeDrawerOpen(open);
          if (open) {
            setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
          }
        }}
        placement="end"
        size="md"
      >
        {() => (
          <>
            <DrawerHeader title="Activity, Telemetry & Alerts" />
            <DrawerBody className="space-y-4">
              <StageBenchmarkBars
                title="Runtime Hardware Profile"
                subtitle={
                  capabilities?.webgpuAvailable
                    ? capabilities.gpuDescription
                    : 'CPU / Live Cloud / Hybrid Execution'
                }
                stages={[
                  {
                    id: 'threads',
                    label: capabilities?.crossOriginIsolated
                      ? 'CPU Multi-Thread WASM'
                      : 'Single-Thread WASM',
                    valueLabel: `${capabilities?.recommendedCpuThreads ?? 1} threads`,
                    ratio: capabilities?.crossOriginIsolated ? 0.85 : 0.35,
                    tone: capabilities?.crossOriginIsolated ? 'lime' : 'yellow',
                  },
                  {
                    id: 'gpu',
                    label: 'WebGPU Acceleration',
                    valueLabel: capabilities?.webgpuAvailable
                      ? capabilities.shaderF16
                        ? 'FP16 Ready'
                        : 'F32 Ready'
                      : 'Unavailable',
                    ratio: capabilities?.webgpuAvailable ? 0.92 : 0.15,
                    tone: capabilities?.webgpuAvailable ? 'accent' : 'yellow',
                  },
                  {
                    id: 'heap',
                    label: 'Browser JS Tab Heap',
                    valueLabel:
                      heapStats.usedMB !== null
                        ? `${heapStats.usedMB} / ${heapStats.limitMB} MB`
                        : 'Active',
                    ratio:
                      heapStats.usedMB && heapStats.limitMB
                        ? Math.min(1, heapStats.usedMB / heapStats.limitMB)
                        : 0.25,
                    tone: 'purple',
                  },
                ]}
              />

              <NotificationCenter
                notifications={notifications}
                onAction={(id, actionId) => {
                  if (actionId === 'dismiss') {
                    setNotifications((prev) => prev.filter((n) => n.id !== id));
                  }
                }}
              />
            </DrawerBody>
          </>
        )}
      </Drawer>

      {/* Desktop Floating Sidebar (hidden automatically in compact ?embed=1 widget mode unless lg) */}
      {!pluginRuntime.isEmbedded && (
        <aside
          className={cx(
            'hidden h-full shrink-0 rounded-2xl border border-border-button-default bg-background-primary-default shadow-sidebar transition-all duration-200 lg:block',
            sidebarCollapsed ? 'w-16' : 'w-72'
          )}
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Off-Canvas Drawer — side bound to the Right-Handed toggle:
          OFF = left (standard), ON = right (right-thumb reach zone) */}
      {mobileMenuOpen && (
        <div
          className={cx(
            'fixed inset-0 z-40 flex lg:hidden',
            settings.oneHandedRight ? 'justify-end' : 'justify-start'
          )}
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            {...drawerSwipeHandlers}
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation drawer"
            className={cx(
              'pb-safe relative z-10 h-full w-[82vw] max-w-[300px] border-border-button-default bg-background-primary-default shadow-2xl',
              settings.oneHandedRight ? 'rounded-l-2xl border-l' : 'rounded-r-2xl border-r'
            )}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area (supports swipe-right to open drawer on mobile) */}
      <div
        {...mainSwipeHandlers}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden"
      >
        {/* Desktop Enterprise Utility Strip */}
        <div className="hidden shrink-0 items-center justify-between gap-3 rounded-2xl border border-border-button-default bg-background-primary-default px-3.5 py-2 shadow-xs lg:flex">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="inline-flex min-w-[240px] items-center justify-between gap-3 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-medium text-text-secondary transition hover:border-accent-500/50 hover:text-text-primary"
          >
            <span className="inline-flex items-center gap-2">
              <RiCommandLine className="size-3.5 text-accent-500" />
              <span>Quick command, search chats, switch tab...</span>
            </span>
            <Kbd>Ctrl K</Kbd>
          </button>

          <div className="flex items-center gap-2">
            {showInstallPill && (
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent-500/40 bg-accent-500/12 px-2.5 py-1.5 text-caption-1-semibold text-accent-500 hover:bg-accent-500/20"
              >
                <RiSmartphoneLine className="size-3.5" />
                <span>
                  {pwa.installState === 'installable'
                    ? 'Install App'
                    : pwa.installState === 'insecure-origin'
                      ? 'PWA Needs HTTPS'
                      : 'PWA Setup'}
                </span>
              </button>
            )}
            <Chip variant="caption" color={engineBadge.ready ? 'lime' : 'soft'}>
              {engineBadge.ready ? `${engineBadge.label} Ready` : engineBadge.label}
            </Chip>
            <button
              type="button"
              onClick={() => updateSettings({ showResourceMonitor: !settings.showResourceMonitor })}
              aria-pressed={settings.showResourceMonitor}
              title={settings.showResourceMonitor ? 'Hide Live Resource Monitor' : 'Show Live Resource Monitor'}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-caption-1-semibold transition-colors',
                settings.showResourceMonitor
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-500'
                  : 'border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary'
              )}
            >
              <RiPulseLine className="size-3.5" />
              <span>{settings.showResourceMonitor ? 'SysMon ON' : 'SysMon'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPaletteOpen(false);
                setInstallHelpOpen(false);
                setRuntimeDrawerOpen(true);
              }}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-secondary hover:text-text-primary"
            >
              <RiCpuLine className="size-3.5 text-accent-500" />
              <span>Telemetry</span>
              {unreadNotificationsCount > 0 && (
                <span className="size-2 rounded-full bg-accent-500" />
              )}
            </button>
          </div>
        </div>

        {/* Toggleable Live System & Device Resource Monitor Taskbar */}
        {settings.showResourceMonitor && (
          <ResourceMonitorBar
            capabilities={capabilities}
            heapStats={heapStats}
            engineBadge={engineBadge}
            pwa={pwa}
            onOpenTelemetryDrawer={() => setRuntimeDrawerOpen(true)}
            onHideBar={() => updateSettings({ showResourceMonitor: false })}
          />
        )}

        {/* Mobile Native PWA Top Header — Menu side bound to Right-Handed toggle:
            OFF = Menu LEFT (standard), ON = Menu RIGHT (thumb reach) */}
        <header className="flex min-h-[48px] shrink-0 items-center justify-between gap-2 rounded-2xl border border-border-button-default bg-background-primary-default px-2 py-1.5 shadow-card lg:hidden">
              {(() => {
                const menuButton = (
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(true)}
                    aria-label="Open navigation & chats drawer"
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-semibold text-text-primary"
                  >
                    <RiMenuLine className="size-4" />
                    <span className="hidden sm:inline">Menu</span>
                  </button>
                );
                const actionsCluster = (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateSettings({ showResourceMonitor: !settings.showResourceMonitor })}
                      aria-pressed={settings.showResourceMonitor}
                      aria-label="Toggle live system resource monitor"
                      className={cx(
                        'inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border transition-colors',
                        settings.showResourceMonitor
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-500'
                          : 'border-border-button-default bg-background-secondary-default text-text-secondary'
                      )}
                    >
                      <RiPulseLine className="size-4" />
                    </button>
                    <ThemeToggle compact />
                  </div>
                );
                const title = (
                  <span className="min-w-0 flex-1 truncate text-center text-body-2-semibold text-text-primary">
                    {section === 'chat'
                      ? activeThread?.title || 'LocalMind Chat'
                      : navItems.find((n) => n.id === section)?.label}
                  </span>
                );
                return settings.oneHandedRight ? (
                  <>
                    {actionsCluster}
                    {title}
                    {menuButton}
                  </>
                ) : (
                  <>
                    {menuButton}
                    {title}
                    {actionsCluster}
                  </>
                );
              })()}
        </header>

        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className={section === 'chat' ? 'flex h-full min-h-0 flex-1 flex-col' : 'hidden'}>
            <SectionErrorBoundary sectionName="Chat Studio">
              <ChatStudio
                capabilities={capabilities}
                activeThreadId={activeThreadId || 'localmind-default'}
                activeThreadTitle={activeThread?.title ?? 'Chat'}
                ragContext={ragContext}
                knowledgeDocCount={knowledgeDocCount}
                onClearRagContext={() => setRagContext(null)}
                onThreadsUpdated={() => void refreshThreads()}
                onKnowledgeUpdated={() => void refreshKnowledgeCount()}
                onOpenKnowledgeBase={() => setSection('knowledge')}
                onNewChat={() => void handleNewChat()}
                onEngineStatusChange={setEngineBadge}
              />
            </SectionErrorBoundary>
          </div>

          <div
            className={
              section === 'search'
                ? 'h-full min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 pr-0.5'
                : 'hidden'
            }
          >
            <SectionErrorBoundary sectionName="Smart Search">
              <Suspense fallback={<SectionLoadingFallback />}>
                <SemanticSearchView
                  preferWebGPU={capabilities?.webgpuAvailable ?? true}
                  onUseResultsInChat={(s) => void handleSendSearchToChat(s)}
                  onOpenSetupWizard={() => setSection('settings')}
                />
              </Suspense>
            </SectionErrorBoundary>
          </div>

          <div
            className={
              section === 'knowledge'
                ? 'h-full min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 pr-0.5'
                : 'hidden'
            }
          >
            <SectionErrorBoundary sectionName="Docs & OCR Studio">
              <Suspense fallback={<SectionLoadingFallback />}>
                <KnowledgeBaseView
                  preferWebGPU={capabilities?.webgpuAvailable ?? true}
                  onUseContextInChat={(s) => void handleSendSearchToChat(s)}
                  onKnowledgeUpdated={() => void refreshKnowledgeCount()}
                />
              </Suspense>
            </SectionErrorBoundary>
          </div>

          <div
            className={
              section === 'settings'
                ? 'h-full min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 pr-0.5'
                : 'hidden'
            }
          >
            <SectionErrorBoundary sectionName="Settings & Deploy Hub">
              <Suspense fallback={<SectionLoadingFallback />}>
                <SettingsHubView
                  capabilities={capabilities}
                  heapStats={heapStats}
                  onRefreshDiagnostics={() => void refreshDiagnostics()}
                  onSyncMariaDB={() => setSection('search')}
                  onOpenChat={() => setSection('chat')}
                />
              </Suspense>
            </SectionErrorBoundary>
          </div>
        </main>
      </div>

      {/* Native Mobile PWA Bottom Tab Bar (swipeable left/right & right-thumb friendly) */}
      <nav
        {...bottomNavSwipeHandlers}
        aria-label="Mobile navigation"
        className="pb-safe -mx-2 -mb-2 mt-1.5 grid shrink-0 grid-cols-4 border-t border-border-button-default bg-background-primary-default/95 px-1 pt-1 backdrop-blur-md sm:-mx-3 sm:-mb-3 lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              aria-pressed={active}
              onClick={() => setSection(item.id)}
              className={cx(
                'relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-caption-2-semibold transition-colors',
                active
                  ? 'border-accent-500/45 bg-accent-500/15 text-accent-500'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              )}
            >
              {active && (
                <span aria-hidden className="absolute inset-x-6 top-0.5 h-1 rounded-full bg-accent-500" />
              )}
              <Icon className="size-4.5" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function AppShell() {
  return (
    <BoardUiDirectionProvider locale="en">
      <DirectionProvider locale="en">
        <AppSettingsProvider>
          <WorkspaceContent />
          <Toaster position="bottom-end" />
        </AppSettingsProvider>
      </DirectionProvider>
    </BoardUiDirectionProvider>
  );
}
