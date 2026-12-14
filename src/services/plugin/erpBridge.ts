export type PluginSection = 'chat' | 'search' | 'knowledge' | 'settings';

export interface PluginRuntimeMode {
  isEmbedded: boolean;
  initialSection: PluginSection;
  hostOrigin: string;
}

export interface HostErpPayload {
  type: 'LOCALMIND_CONTEXT_PUSH' | 'LOCALMIND_OPEN_TAB' | 'LOCALMIND_ASK';
  context?: string;
  section?: PluginSection;
  prompt?: string;
}

export function detectPluginRuntimeMode(): PluginRuntimeMode {
  if (typeof window === 'undefined') {
    return { isEmbedded: false, initialSection: 'chat', hostOrigin: '*' };
  }
  const params = new URLSearchParams(window.location.search);
  const embedParam = params.get('embed') === '1' || params.get('mode') === 'widget';
  const insideIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const rawSection = params.get('tab');
  const initialSection: PluginSection =
    rawSection === 'search' || rawSection === 'knowledge' || rawSection === 'settings'
      ? rawSection
      : 'chat';

  return {
    isEmbedded: embedParam || insideIframe,
    initialSection,
    hostOrigin: params.get('hostOrigin') || '*',
  };
}

export function notifyHostErp(event: string, data?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  try {
    window.parent.postMessage({ source: 'localmind-ai', event, data }, '*');
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

export function subscribeHostErpMessages(
  allowedOrigin: string,
  handler: (msg: HostErpPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onMessage = (event: MessageEvent<unknown>) => {
    if (allowedOrigin !== '*' && event.origin !== allowedOrigin) return;
    if (!event.data || typeof event.data !== 'object') return;
    const payload = event.data as Partial<HostErpPayload>;
    if (
      payload.type === 'LOCALMIND_CONTEXT_PUSH' ||
      payload.type === 'LOCALMIND_OPEN_TAB' ||
      payload.type === 'LOCALMIND_ASK'
    ) {
      handler(payload as HostErpPayload);
    }
  };
  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}

export function buildEmbedIframeSnippet(baseUrl: string): string {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  return `<!-- LocalMind AI Floating ERP Plugin (works standalone or inside any ERP) -->
<iframe
  src="${cleanUrl}/?embed=1"
  title="LocalMind AI Copilot"
  allow="microphone; camera"
  style="width: 420px; height: 640px; border: 1px solid #2d3c59; border-radius: 16px;"
></iframe>`;
}
