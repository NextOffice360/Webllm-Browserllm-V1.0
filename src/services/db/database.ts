import Dexie, { type EntityTable } from 'dexie';

export interface Product {
  id?: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
  embedding?: number[];
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  unread?: boolean;
  pinned?: boolean;
  modelMode?: string;
}

export interface ChatCitation {
  docId?: number;
  title: string;
  chunkIndex?: number;
  excerpt: string;
  sourceType: 'kb' | 'catalog' | 'attachment';
}

export interface StoredChatMessage {
  id?: number;
  threadId: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
  createdAt: number;
}

export interface KnowledgeDoc {
  id?: number;
  title: string;
  fileType: string;
  sizeBytes: number;
  chunkCount: number;
  createdAt: number;
  /** Optional online origin (URL-imported records). Absent for local files —
   *  the UI only renders an "Open online" link when this exists. */
  sourceUrl?: string;
}

export interface KnowledgeChunk {
  id?: number;
  docId: number;
  docTitle: string;
  chunkIndex: number;
  text: string;
  embedding?: number[];
}

export interface DownloadMeta {
  url: string;
  fileName: string;
  totalBytes: number;
  loadedBytes: number;
  chunkSize: number;
  totalChunks: number;
  completedChunks: number;
  contentType: string;
  etag?: string;
  updatedAt: number;
}

export interface DownloadChunk {
  id: string; // `${url}::${chunkIndex}`
  url: string;
  chunkIndex: number;
  data: ArrayBuffer;
}

export interface FolderHandleEntry {
  id: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  updatedAt: number;
}

class LowEndERPDatabase extends Dexie {
  products!: EntityTable<Product, 'id'>;
  threads!: EntityTable<ChatThread, 'id'>;
  chatMessages!: EntityTable<StoredChatMessage, 'id'>;
  knowledgeDocs!: EntityTable<KnowledgeDoc, 'id'>;
  knowledgeChunks!: EntityTable<KnowledgeChunk, 'id'>;
  downloadMeta!: EntityTable<DownloadMeta, 'url'>;
  downloadChunks!: EntityTable<DownloadChunk, 'id'>;
  folderHandles!: EntityTable<FolderHandleEntry, 'id'>;

  constructor() {
    super('LowEndERPDatabase');
    this.version(1).stores({
      products: '++id, sku, name, category',
    });
    this.version(2).stores({
      products: '++id, sku, name, category',
      threads: 'id, updatedAt, pinned',
      chatMessages: '++id, threadId, createdAt',
    });
    this.version(3).stores({
      products: '++id, sku, name, category',
      threads: 'id, updatedAt, pinned',
      chatMessages: '++id, threadId, createdAt',
      knowledgeDocs: '++id, title, createdAt',
      knowledgeChunks: '++id, docId, chunkIndex',
    });
    this.version(4).stores({
      products: '++id, sku, name, category',
      threads: 'id, updatedAt, pinned',
      chatMessages: '++id, threadId, createdAt',
      knowledgeDocs: '++id, title, createdAt',
      knowledgeChunks: '++id, docId, chunkIndex',
      downloadMeta: 'url, updatedAt',
      downloadChunks: 'id, url, chunkIndex',
    });
    this.version(5).stores({
      products: '++id, sku, name, category',
      threads: 'id, updatedAt, pinned',
      chatMessages: '++id, threadId, createdAt',
      knowledgeDocs: '++id, title, createdAt',
      knowledgeChunks: '++id, docId, chunkIndex',
      downloadMeta: 'url, updatedAt',
      downloadChunks: 'id, url, chunkIndex',
      folderHandles: 'id, updatedAt',
    });
  }
}

export const db = new LowEndERPDatabase();

export const DEFAULT_PHP_API_URL = './php-api/products.php';
export const DEFAULT_PHP_SETUP_URL = './php-api/setup.php';

export const SAMPLE_PRODUCTS: Omit<Product, 'id'>[] = [
  {
    sku: 'APP-WNT-01',
    name: 'Alpine Insulated Winter Parka',
    category: 'Apparel',
    price: 129.99,
    stock: 42,
    description: 'Waterproof thermal down coat built for freezing outdoor shifts and snow.',
  },
  {
    sku: 'APP-GLV-02',
    name: 'Thermal Fleece Work Gloves',
    category: 'Apparel',
    price: 24.5,
    stock: 118,
    description: 'Cold-weather insulated grip gloves for refrigerated warehouse teams.',
  },
  {
    sku: 'WRH-SCN-03',
    name: 'Rugged 2D Wireless Barcode Scanner',
    category: 'Warehouse Hardware',
    price: 185.0,
    stock: 19,
    description: 'Bluetooth handheld inventory scanner for fast pallet and shelf stocktakes.',
  },
  {
    sku: 'WRH-LBL-04',
    name: 'Direct Thermal Shipping Label Printer',
    category: 'Warehouse Hardware',
    price: 149.0,
    stock: 11,
    description: 'Inkless 4x6 dispatch label printer compatible with USB and mobile POS.',
  },
  {
    sku: 'OFC-CHR-05',
    name: 'Ergonomic Mesh Task Chair',
    category: 'Office Furniture',
    price: 245.0,
    stock: 14,
    description: 'Adjustable lumbar support desk seating for long accounting and ERP sessions.',
  },
  {
    sku: 'OFC-DSK-06',
    name: 'Dual-Motor Standing Desk Frame',
    category: 'Office Furniture',
    price: 320.0,
    stock: 7,
    description: 'Electric sit-stand workstation frame supporting heavy multi-monitor setups.',
  },
  {
    sku: 'HDW-BLT-07',
    name: 'Stainless Steel M8 Anchor Bolts (100-Pack)',
    category: 'Industrial Fasteners',
    price: 18.75,
    stock: 340,
    description: 'Corrosion-resistant masonry and racking bolts for warehouse shelving assembly.',
  },
  {
    sku: 'PWR-UPS-08',
    name: 'Compact 650VA Backup UPS Battery',
    category: 'Power & Networking',
    price: 79.0,
    stock: 26,
    description: 'Surge-protected battery backup keeping routers and billing terminals online.',
  },
  {
    sku: 'PKG-TP-09',
    name: 'Heavy-Duty Acrylic Packing Tape (24 Rolls)',
    category: 'Packaging Supplies',
    price: 36.0,
    stock: 95,
    description: 'High-tack carton sealing tape for corrugated fulfillment boxes.',
  },
  {
    sku: 'SAF-VST-10',
    name: 'Hi-Vis Reflective Safety Vest',
    category: 'Safety Gear',
    price: 14.25,
    stock: 210,
    description: 'Breathable neon vest with 360-degree reflective strips for loading docks.',
  },
  {
    sku: 'POS-RCT-11',
    name: 'BPA-Free 80mm Thermal Receipt Rolls (50-Pack)',
    category: 'POS Consumables',
    price: 44.0,
    stock: 63,
    description: 'Crisp high-contrast paper rolls for retail cash drawers and invoice kiosks.',
  },
  {
    sku: 'CLN-SAN-12',
    name: 'Industrial Citrus Surface Degreaser (5L)',
    category: 'Facility Maintenance',
    price: 29.5,
    stock: 31,
    description: 'Concentrated floor and machinery cleaner for workshops and loading bays.',
  },
];

export async function listThreads(): Promise<ChatThread[]> {
  const all = await db.threads.toArray();
  return all.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export async function createThread(title = 'New Chat', modelMode?: string): Promise<ChatThread> {
  const now = Date.now();
  const thread: ChatThread = {
    id: `t_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    createdAt: now,
    updatedAt: now,
    unread: false,
    pinned: false,
    modelMode,
  };
  await db.threads.put(thread);
  return thread;
}

export async function getThreadMessages(threadId: string): Promise<StoredChatMessage[]> {
  return db.chatMessages.where('threadId').equals(threadId).sortBy('createdAt');
}

export async function saveThreadMessages(
  threadId: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string; citations?: ChatCitation[] }>,
  titleOverride?: string
): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.threads, db.chatMessages, async () => {
    await db.chatMessages.where('threadId').equals(threadId).delete();
    if (messages.length > 0) {
      await db.chatMessages.bulkAdd(
        messages.map((m, idx) => ({
          threadId,
          role: m.role,
          content: m.content,
          citations: m.citations,
          createdAt: now + idx,
        }))
      );
    }
    const existing = await db.threads.get(threadId);
    const derivedTitle =
      titleOverride ??
      (existing && existing.title !== 'New Chat'
        ? existing.title
        : messages.find((m) => m.role === 'user')?.content.slice(0, 46) || 'New Chat');
    await db.threads.put({
      id: threadId,
      title: derivedTitle,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      unread: existing?.unread ?? false,
      pinned: existing?.pinned ?? false,
      modelMode: existing?.modelMode,
    });
  });
}

export async function toggleThreadPin(threadId: string): Promise<void> {
  const t = await db.threads.get(threadId);
  if (t) {
    await db.threads.update(threadId, { pinned: !t.pinned });
  }
}

export async function toggleThreadUnread(threadId: string): Promise<void> {
  const t = await db.threads.get(threadId);
  if (t) {
    await db.threads.update(threadId, { unread: !t.unread });
  }
}

export async function deleteThread(threadId: string): Promise<void> {
  await db.transaction('rw', db.threads, db.chatMessages, async () => {
    await db.chatMessages.where('threadId').equals(threadId).delete();
    await db.threads.delete(threadId);
  });
}

export async function addKnowledgeDocument(
  title: string,
  fileType: string,
  sizeBytes: number,
  chunks: Array<{ index: number; text: string }>,
  sourceUrl?: string
): Promise<number> {
  return db.transaction('rw', db.knowledgeDocs, db.knowledgeChunks, async () => {
    const docId = await db.knowledgeDocs.add({
      title,
      fileType,
      sizeBytes,
      chunkCount: chunks.length,
      createdAt: Date.now(),
      ...(sourceUrl ? { sourceUrl } : {}),
    });
    if (chunks.length > 0 && typeof docId === 'number') {
      await db.knowledgeChunks.bulkAdd(
        chunks.map((c) => ({
          docId,
          docTitle: title,
          chunkIndex: c.index,
          text: c.text,
        }))
      );
    }
    return docId as number;
  });
}

export async function deleteKnowledgeDocument(docId: number): Promise<void> {
  await db.transaction('rw', db.knowledgeDocs, db.knowledgeChunks, async () => {
    await db.knowledgeChunks.where('docId').equals(docId).delete();
    await db.knowledgeDocs.delete(docId);
  });
}

export async function clearKnowledgeBase(): Promise<void> {
  await db.transaction('rw', db.knowledgeDocs, db.knowledgeChunks, async () => {
    await db.knowledgeChunks.clear();
    await db.knowledgeDocs.clear();
  });
}

export function formatProductForEmbedding(
  product: Pick<Product, 'name' | 'category' | 'description' | 'sku'>
): string {
  return `${product.name} (${product.category}, SKU ${product.sku}): ${product.description}`;
}

export async function seedDatabaseIfEmpty(): Promise<number> {
  const count = await db.products.count();
  if (count === 0) {
    await db.products.bulkAdd(SAMPLE_PRODUCTS);
    return SAMPLE_PRODUCTS.length;
  }
  return count;
}

export async function resetSampleDatabase(): Promise<void> {
  await db.products.clear();
  await db.products.bulkAdd(SAMPLE_PRODUCTS);
}

export interface PhpSyncResult {
  ok: boolean;
  count: number;
  error?: string;
}

export async function syncFromPhpApi(apiUrl: string): Promise<PhpSyncResult> {
  try {
    const response = await fetch(apiUrl, { method: 'GET' });
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        count: 0,
        error: 'PHP API endpoint did not return JSON (normal when running locally without PHP).',
      };
    }

    const data = (await response.json()) as {
      ok?: boolean;
      products?: Array<Omit<Product, 'id'> & { id?: number }>;
      error?: string;
    };

    if (!response.ok || !data.ok || !Array.isArray(data.products)) {
      return {
        ok: false,
        count: 0,
        error: data.error ?? `HTTP ${response.status}`,
      };
    }

    const existing = await db.products.toArray();
    const localEmbeddingsBySku = new Map<string, number[]>();
    for (const item of existing) {
      if (item.embedding?.length) {
        localEmbeddingsBySku.set(item.sku, item.embedding);
      }
    }

    const merged: Omit<Product, 'id'>[] = data.products.map((p) => ({
      sku: String(p.sku),
      name: String(p.name),
      category: String(p.category || 'General'),
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      description: String(p.description || ''),
      embedding:
        Array.isArray(p.embedding) && p.embedding.length > 0
          ? p.embedding
          : localEmbeddingsBySku.get(String(p.sku)),
    }));

    await db.transaction('rw', db.products, async () => {
      await db.products.clear();
      if (merged.length > 0) {
        await db.products.bulkAdd(merged);
      }
    });

    return { ok: true, count: merged.length };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function createProductInPhpApi(
  apiUrl: string,
  product: Omit<Product, 'id'>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product),
    });
    const data = (await response.json()) as { ok?: boolean; error?: string };
    if (!response.ok || !data.ok) {
      return { ok: false, error: data.error ?? `HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function pushEmbeddingsToPhpApi(
  apiUrl: string,
  embeddings: Array<{ sku: string; embedding: number[] }>
): Promise<boolean> {
  if (embeddings.length === 0) return true;
  try {
    const response = await fetch(apiUrl, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeddings }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}
