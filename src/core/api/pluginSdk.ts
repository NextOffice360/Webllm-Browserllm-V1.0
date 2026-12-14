import { db, listThreads, seedDatabaseIfEmpty } from '@/services/db/database';
import {
  buildEmbedIframeSnippet,
  detectPluginRuntimeMode,
  notifyHostErp,
  subscribeHostErpMessages,
} from '@/services/plugin/erpBridge';
import { detectDeviceCapabilities } from '@/services/ai/models';
import { scanVaultInventory } from '@/services/ai/modelVault';

/**
 * Standardized LocalMind Core SDK for standalone modules, ERP host iframes,
 * browser extensions, and programmatic REST/worker bridges.
 */
export const LocalMindSDK = {
  detectPluginRuntimeMode,
  notifyHostErp,
  subscribeHostErpMessages,
  buildEmbedIframeSnippet,
  detectDeviceCapabilities,
  scanVaultInventory,
  listThreads,
  async queryInventory(keyword = '') {
    await seedDatabaseIfEmpty();
    const all = await db.products.toArray();
    const q = keyword.trim().toLowerCase();
    if (!q) return all;
    return all.filter((p) =>
      `${p.sku} ${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q)
    );
  },
};
