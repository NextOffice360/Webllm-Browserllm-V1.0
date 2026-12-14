import {
  RiAddLine,
  RiBookOpenLine,
  RiChat3Line,
  RiContrast2Line,
  RiCpuLine,
  RiSearchLine,
  RiSettings4Line,
  RiSmartphoneLine,
} from '@remixicon/react';
import {
  CommandPalette,
  CommandPaletteItem,
  CommandPaletteSection,
} from '@/components/base/command-palette/command-palette';
import type { ChatThread } from '@/services/db/database';
import type { PluginSection } from '@/services/plugin/erpBridge';

export interface GlobalCommandPaletteProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  threads: ChatThread[];
  showInstallApp: boolean;
  onNavigate: (section: PluginSection) => void;
  onSelectThread: (threadId: string) => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
  onOpenRuntimeDrawer: () => void;
  onInstallApp: () => void;
}

export function GlobalCommandPalette({
  isOpen,
  onOpenChange,
  threads,
  showInstallApp,
  onNavigate,
  onSelectThread,
  onNewChat,
  onToggleTheme,
  onOpenRuntimeDrawer,
  onInstallApp,
}: GlobalCommandPaletteProps) {
  const handleAction = (key: string | number) => {
    const id = String(key);
    onOpenChange(false);

    if (id === 'nav:chat') return onNavigate('chat');
    if (id === 'nav:search') return onNavigate('search');
    if (id === 'nav:knowledge') return onNavigate('knowledge');
    if (id === 'nav:settings') return onNavigate('settings');
    if (id === 'act:new-chat') return onNewChat();
    if (id === 'act:theme') return onToggleTheme();
    if (id === 'act:runtime') return onOpenRuntimeDrawer();
    if (id === 'act:install') return onInstallApp();
    if (id.startsWith('thread:')) {
      const tid = id.slice(7);
      onSelectThread(tid);
    }
  };

  return (
    <CommandPalette
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onAction={handleAction}
      placeholder="Jump to workspace, thread, command, or runtime..."
      emptyState="No matching commands or chats."
    >
      <CommandPaletteSection title="Workspaces">
        <CommandPaletteItem id="nav:chat" icon={RiChat3Line} description="Workspace">
          Private AI Chat Studio
        </CommandPaletteItem>
        <CommandPaletteItem id="nav:search" icon={RiSearchLine} description="ERP Vectors">
          Semantic Catalog Search
        </CommandPaletteItem>
        <CommandPaletteItem id="nav:knowledge" icon={RiBookOpenLine} description="OCR & RAG">
          Docs, OCR &amp; Knowledge Base
        </CommandPaletteItem>
        <CommandPaletteItem id="nav:settings" icon={RiSettings4Line} description="Live API & Vault">
          Settings, Voice &amp; Deploy Hub
        </CommandPaletteItem>
      </CommandPaletteSection>

      <CommandPaletteSection title="Quick Actions">
        <CommandPaletteItem id="act:new-chat" icon={RiAddLine} shortcut="N">
          Start New Chat Thread
        </CommandPaletteItem>
        <CommandPaletteItem id="act:runtime" icon={RiCpuLine}>
          Inspect Runtime Telemetry &amp; Context Window
        </CommandPaletteItem>
        <CommandPaletteItem id="act:theme" icon={RiContrast2Line}>
          Toggle Light / Dark Theme
        </CommandPaletteItem>
        {showInstallApp && (
          <CommandPaletteItem id="act:install" icon={RiSmartphoneLine}>
            Install Native PWA App
          </CommandPaletteItem>
        )}
      </CommandPaletteSection>

      {threads.length > 0 && (
        <CommandPaletteSection title="Recent Threads">
          {threads.slice(0, 6).map((t) => (
            <CommandPaletteItem
              key={t.id}
              id={`thread:${t.id}`}
              icon={RiChat3Line}
              description="Open chat"
            >
              {t.title}
            </CommandPaletteItem>
          ))}
        </CommandPaletteSection>
      )}
    </CommandPalette>
  );
}
