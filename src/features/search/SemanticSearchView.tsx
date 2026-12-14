import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RiAddLine,
  RiArchiveLine,
  RiCheckLine,
  RiDatabase2Line,
  RiMore2Fill,
  RiRefreshLine,
  RiSearchLine,
  RiServerLine,
  RiShutDownLine,
  RiSparkling2Line,
  RiStopFill,
} from '@remixicon/react';
import { Mic, Square } from 'lucide-react';
import { useAppSettings } from '@/app/AppSettingsContext';
import {
  cosineSimilarity,
  createProductInPhpApi,
  db,
  DEFAULT_PHP_API_URL,
  formatProductForEmbedding,
  pushEmbeddingsToPhpApi,
  resetSampleDatabase,
  seedDatabaseIfEmpty,
  syncFromPhpApi,
  type Product,
} from '@/services/db/database';
import {
  parseProductsFromFileText,
  readUploadedFileAsText,
} from '@/services/media/documentParser';
import { EMBEDDING_MODEL } from '@/services/ai/models';
import type { ProgressSnapshot } from '@/services/ai/progress';
import {
  containsDevanagari,
  startNativeVoiceRecognition,
  transliterateDevanagariToUrdu,
  tryNativeBrowserTranslate,
  VOICE_LANGUAGES,
} from '@/services/media/voice';
import { Accordion, AccordionItem } from '@/components/base/accordion/accordion';
import {
  Dropdown,
  DropdownDivider,
  DropdownGroup,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from '@/components/base/dropdown/dropdown';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Chip } from '@/shared/ui/boardui/chip';
import { Meter } from '@/shared/ui/boardui/meter';
import { ProgressPanel } from '@/shared/ui/progress-panel';
import { toast } from '@/shared/ui/boardui/toast';

export interface ScoredProduct extends Product {
  score: number;
}

type CatalogSource = 'local' | 'mariadb';

interface AISearchProps {
  preferWebGPU: boolean;
  onUseResultsInChat?: (summaryContext: string) => void;
  onOpenSetupWizard?: () => void;
}

const QUICK_QUERIES = [
  'cold weather jacket and gloves',
  'warehouse barcode scanner',
  'ergonomic office chair',
  'backup power battery',
];

const SOURCE_STORAGE_KEY = 'browser_ai_catalog_source';
const API_URL_STORAGE_KEY = 'browser_ai_php_api_url';

export default function SemanticSearchView({
  preferWebGPU,
  onUseResultsInChat,
  onOpenSetupWizard,
}: AISearchProps) {
  const { settings, updateSettings } = useAppSettings();
  const [isListening, setIsListening] = useState(false);
  const voiceStopRef = useRef<(() => void) | null>(null);
  const [query, setQuery] = useState(() => {
    try {
      return sessionStorage.getItem('browser_ai_search_query') || '';
    } catch {
      return '';
    }
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [results, setResults] = useState<ScoredProduct[]>([]);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [activeDevice, setActiveDevice] = useState<'webgpu' | 'wasm' | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const [catalogSource, setCatalogSource] = useState<CatalogSource>(() => {
    const saved = localStorage.getItem(SOURCE_STORAGE_KEY);
    return saved === 'mariadb' ? 'mariadb' : 'local';
  });
  const [phpApiUrl, setPhpApiUrl] = useState<string>(
    () => localStorage.getItem(API_URL_STORAGE_KEY) || DEFAULT_PHP_API_URL
  );
  const [showDataSourcePanel, setShowDataSourcePanel] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  interface NewProductDraft {
    sku: string;
    name: string;
    category: string;
    price: string;
    stock: string;
    description: string;
  }

  const [newItem, setNewItem] = useState<NewProductDraft>(() => {
    const fallback: NewProductDraft = {
      sku: '',
      name: '',
      category: 'Warehouse Hardware',
      price: '49.00',
      stock: '25',
      description: '',
    };
    try {
      const saved = sessionStorage.getItem('browser_ai_new_product_draft');
      return saved ? { ...fallback, ...(JSON.parse(saved) as Partial<NewProductDraft>) } : fallback;
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('browser_ai_search_query', query);
    } catch {
      // Ignore storage errors
    }
  }, [query]);

  useEffect(() => {
    try {
      sessionStorage.setItem('browser_ai_new_product_draft', JSON.stringify(newItem));
    } catch {
      // Ignore storage errors
    }
  }, [newItem]);

  const workerRef = useRef<Worker | null>(null);
  const pendingQueryRef = useRef<string | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const catalogSourceRef = useRef(catalogSource);
  const phpApiUrlRef = useRef(phpApiUrl);

  useEffect(() => {
    catalogSourceRef.current = catalogSource;
    localStorage.setItem(SOURCE_STORAGE_KEY, catalogSource);
  }, [catalogSource]);

  useEffect(() => {
    phpApiUrlRef.current = phpApiUrl;
    localStorage.setItem(API_URL_STORAGE_KEY, phpApiUrl);
  }, [phpApiUrl]);

  const refreshProducts = useCallback(async () => {
    await seedDatabaseIfEmpty();
    const list = await db.products.toArray();
    setProducts(list);
    return list;
  }, []);

  const handleSyncMariaDB = useCallback(
    async (silentIfUnreachable = false) => {
      setIsBusy(true);
      setStatus(`Syncing products from ${phpApiUrlRef.current}...`);
      const res = await syncFromPhpApi(phpApiUrlRef.current);
      if (res.ok) {
        const list = await db.products.toArray();
        setProducts(list);
        setStatus(`Synced ${res.count} products from MariaDB (cached locally for offline use).`);
      } else {
        await refreshProducts();
        if (silentIfUnreachable) {
          setStatus('Using offline IndexedDB catalog (PHP API not reachable).');
        } else {
          setStatus(`PHP/MariaDB unreachable (${res.error}) — using offline IndexedDB catalog.`);
        }
      }
      setIsBusy(false);
    },
    [refreshProducts]
  );

  const scoreProducts = useCallback(async (queryEmbedding: number[]) => {
    const allProducts = await db.products.toArray();
    setProducts(allProducts);

    const scored: ScoredProduct[] = allProducts
      .map((product) => ({
        ...product,
        score: product.embedding ? cosineSimilarity(queryEmbedding, product.embedding) : 0,
      }))
      .sort((a, b) => b.score - a.score);

    setResults(scored.slice(0, 6));
    setIsBusy(false);
    setStatus(`Showing best matches from ${allProducts.length} local items.`);
  }, []);

  const indexMissingProducts = useCallback(async () => {
    const allProducts = await db.products.toArray();
    const missing = allProducts.filter((p) => !p.embedding || p.embedding.length === 0);

    if (missing.length === 0) {
      if (pendingQueryRef.current) {
        const q = pendingQueryRef.current;
        pendingQueryRef.current = null;
        setStatus('Searching by meaning...');
        workerRef.current?.postMessage({ type: 'embed', payload: { text: q } });
      } else {
        setIsBusy(false);
      }
      return;
    }

    setStatus(`Preparing ${missing.length} products for smart search...`);
    workerRef.current?.postMessage({
      type: 'embedBatch',
      payload: {
        items: missing
          .filter((p): p is Product & { id: number } => typeof p.id === 'number')
          .map((p) => ({
            id: p.id,
            text: formatProductForEmbedding(p),
          })),
      },
    });
  }, []);

  useEffect(() => {
    if (catalogSource === 'mariadb') {
      void handleSyncMariaDB(true);
    } else {
      void refreshProducts();
    }
  }, [catalogSource, handleSyncMariaDB, refreshProducts]);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(new URL('../../workers/aiWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = async (e: MessageEvent) => {
      const { type, payload } = e.data;

      if (type === 'status') {
        setStatus(String(payload));
        setProgress((prev) =>
          prev
            ? { ...prev, phaseLabel: String(payload) }
            : { percent: 4, remainingPercent: 96, phaseLabel: String(payload) }
        );
      } else if (type === 'progress') {
        setProgress(payload as ProgressSnapshot);
      } else if (type === 'ready') {
        setModelReady(true);
        setProgress({ percent: 100, remainingPercent: 0, phaseLabel: 'Model ready' });
        setActiveDevice(payload?.device ?? 'wasm');
        await indexMissingProducts();
      } else if (type === 'batchProgress') {
        const snap = payload as ProgressSnapshot;
        setProgress(snap);
        setStatus(snap.phaseLabel);
      } else if (type === 'batchResult') {
        const updates: Array<{ id: number; embedding: number[] }> = payload.results;
        const skuEmbeddings: Array<{ sku: string; embedding: number[] }> = [];

        await db.transaction('rw', db.products, async () => {
          for (const entry of updates) {
            await db.products.update(entry.id, { embedding: entry.embedding });
            const prod = await db.products.get(entry.id);
            if (prod) {
              skuEmbeddings.push({ sku: prod.sku, embedding: entry.embedding });
            }
          }
        });

        if (catalogSourceRef.current === 'mariadb' && skuEmbeddings.length > 0) {
          void pushEmbeddingsToPhpApi(phpApiUrlRef.current, skuEmbeddings);
        }

        const latest = await db.products.toArray();
        setProducts(latest);

        if (pendingQueryRef.current) {
          const q = pendingQueryRef.current;
          pendingQueryRef.current = null;
          setStatus('Matching products...');
          worker.postMessage({ type: 'embed', payload: { text: q } });
        } else {
          setIsBusy(false);
          setStatus('Catalog ready for smart search!');
        }
      } else if (type === 'embeddingResult') {
        await scoreProducts(payload.embedding);
      } else if (type === 'error') {
        pendingQueryRef.current = null;
        setIsBusy(false);
        setStatus(`Error: ${payload}`);
      }
    };

    workerRef.current = worker;
    return worker;
  }, [indexMissingProducts, scoreProducts]);

  useEffect(() => {
    return () => {
      voiceStopRef.current?.();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const handleToggleVoiceSearch = () => {
    if (isListening) {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      setIsListening(false);
      return;
    }

    setIsListening(true);
    setStatus(
      settings.voiceLang.startsWith('ur')
        ? 'Listening in Urdu (اردو بولیں)...'
        : `Listening (${settings.voiceLang})...`
    );

    voiceStopRef.current = startNativeVoiceRecognition({
      lang: settings.voiceLang,
      onInterim: (interim) => {
        const clean =
          settings.voiceLang.startsWith('ur') && containsDevanagari(interim)
            ? transliterateDevanagariToUrdu(interim)
            : interim;
        setQuery(clean);
      },
      onFinal: async (spoken) => {
        setIsListening(false);
        voiceStopRef.current = null;
        const normalizedSpoken =
          settings.voiceLang.startsWith('ur') && containsDevanagari(spoken)
            ? transliterateDevanagariToUrdu(spoken)
            : spoken;
        let searchInput = normalizedSpoken;
        if (
          settings.autoTranslateVoiceToEnglish &&
          !settings.voiceLang.startsWith('en')
        ) {
          const translated = await tryNativeBrowserTranslate(
            normalizedSpoken,
            settings.voiceLang,
            'en'
          );
          if (translated) {
            searchInput = translated;
            setStatus(`Voice (${normalizedSpoken}) -> Translated: "${translated}"`);
          }
        }
        setQuery(searchInput);
        void runSearch(searchInput);
      },
      onError: (msg) => {
        setIsListening(false);
        voiceStopRef.current = null;
        setStatus(msg);
        toast.error('Voice input', { description: msg });
      },
      onEnd: () => {
        setIsListening(false);
        voiceStopRef.current = null;
      },
    });
  };

  const runInstantKeywordMatches = useCallback(async (trimmed: string) => {
    const all = await db.products.toArray();
    const tokens = trimmed.toLowerCase().split(/\W+/).filter((t) => t.length >= 2);
    if (tokens.length === 0) return;
    const instant = all
      .map((p) => {
        const hay = `${p.name} ${p.category} ${p.sku} ${p.description}`.toLowerCase();
        const hits = tokens.filter((t) => hay.includes(t)).length;
        return { ...p, score: hits > 0 ? Math.min(0.95, 0.35 + (hits / tokens.length) * 0.55) : 0 };
      })
      .filter((p) => p.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    if (instant.length > 0) {
      setResults(instant);
    }
  }, []);

  const runSearch = async (textToSearch: string) => {
    const trimmed = textToSearch.trim();
    if (!trimmed) return;

    setQuery(trimmed);
    await runInstantKeywordMatches(trimmed);
    setIsBusy(true);
    const worker = ensureWorker();

    if (!modelReady) {
      pendingQueryRef.current = trimmed;
      setStatus(`Downloading lightweight search model (${EMBEDDING_MODEL.approxSizeLabel})...`);
      worker.postMessage({ type: 'loadModel', payload: { preferWebGPU } });
      return;
    }

    const unindexed = (await db.products.toArray()).some((p) => !p.embedding?.length);
    if (unindexed) {
      pendingQueryRef.current = trimmed;
      await indexMissingProducts();
      return;
    }

    setStatus('Searching...');
    worker.postMessage({ type: 'embed', payload: { text: trimmed } });
  };

  const handleStopOrUnload = (reason: 'stopped' | 'unloaded') => {
    workerRef.current?.terminate();
    workerRef.current = null;
    pendingQueryRef.current = null;
    setModelReady(false);
    setActiveDevice(null);
    setProgress(null);
    setIsBusy(false);
    setStatus(
      reason === 'stopped'
        ? 'Search model loading/indexing stopped.'
        : 'Search AI model unloaded from memory.'
    );
  };

  const handleImportCatalogFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await readUploadedFileAsText(file, {
        ocrLang: settings.ocrLang,
        onStatus: (m) => setStatus(m),
      });
      const rows = parseProductsFromFileText(file.name, text);
      if (rows.length === 0) {
        setStatus(`No valid product rows found in "${file.name}".`);
        return;
      }

      await db.products.bulkAdd(rows);
      if (catalogSource === 'mariadb') {
        for (const row of rows) {
          await createProductInPhpApi(phpApiUrl, row);
        }
      }
      await refreshProducts();
      setStatus(`Imported ${rows.length} product(s) from "${file.name}".`);

      if (modelReady) {
        setIsBusy(true);
        await indexMissingProducts();
      }
    } catch (err) {
      setStatus(`Import error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportCatalogCsv = async () => {
    const all = await db.products.toArray();
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      'sku,name,category,price,stock,description',
      ...all.map((p) =>
        [esc(p.sku), esc(p.name), esc(p.category), p.price, p.stock, esc(p.description)].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'erp-products-catalog.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name.trim() || !newItem.description.trim()) return;

    const itemToSave: Omit<Product, 'id'> = {
      sku: newItem.sku.trim() || `ITEM-${Date.now().toString().slice(-4)}`,
      name: newItem.name.trim(),
      category: newItem.category.trim() || 'General',
      price: Number.parseFloat(newItem.price) || 0,
      stock: Number.parseInt(newItem.stock, 10) || 0,
      description: newItem.description.trim(),
    };

    await db.products.add(itemToSave);

    let savedNote = 'Product saved locally!';
    if (catalogSource === 'mariadb') {
      const apiRes = await createProductInPhpApi(phpApiUrl, itemToSave);
      savedNote = apiRes.ok
        ? 'Product saved to MariaDB & local cache!'
        : `Saved locally (MariaDB sync failed: ${apiRes.error})`;
    }

    setNewItem({
      sku: '',
      name: '',
      category: 'Warehouse Hardware',
      price: '49.00',
      stock: '25',
      description: '',
    });
    setShowAddForm(false);
    await refreshProducts();

    if (modelReady) {
      setIsBusy(true);
      await indexMissingProducts();
    } else {
      setStatus(savedNote);
    }
  };

  const handleResetCatalog = async () => {
    await resetSampleDatabase();
    setResults([]);
    await refreshProducts();
    if (modelReady) {
      setIsBusy(true);
      await indexMissingProducts();
    } else {
      setStatus('Sample product catalog restored.');
    }
  };

  const handleSendToChat = () => {
    if (!onUseResultsInChat || results.length === 0) return;
    const summary = results
      .slice(0, 4)
      .map(
        (r) =>
          `- [${r.sku}] ${r.name} (${r.category}, $${r.price.toFixed(2)}, stock: ${r.stock}, match: ${(r.score * 100).toFixed(1)}%): ${r.description}`
      )
      .join('\n');
    onUseResultsInChat(summary);
  };

  const indexedCount = products.filter((p) => p.embedding && p.embedding.length > 0).length;
  const totalCatalogValue = products.reduce((sum, p) => sum + p.price * p.stock, 0);
  const indexPercent =
    products.length > 0 ? Math.min(100, Math.round((indexedCount / products.length) * 100)) : 0;

  return (
    <div className="flex w-full flex-col gap-3.5 sm:gap-4">
      {/* Collapsible KPI Summary (collapsed by default so Search sits front-and-center) */}
      <Accordion variant="separated" defaultExpandedKeys={[]}>
        <AccordionItem
          id="kpis"
          title={`Catalog & Vector Overview (${products.length} SKUs · ${indexPercent}% indexed)`}
          description={`$${totalCatalogValue.toLocaleString(undefined, { maximumFractionDigits: 0 })} inventory · ${catalogSource === 'mariadb' ? 'PHP + MariaDB' : 'Offline IndexedDB'}`}
        >
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 pt-1">
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <span className="text-caption-1-medium text-text-tertiary">Catalog Items</span>
          <div className="mt-1 text-title-2-semibold text-text-primary tabular-nums">{products.length}</div>
          <span className="text-caption-1-regular text-text-secondary">Local ERP SKUs</span>
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption-1-medium text-text-tertiary">Vector Index</span>
            <span className="text-caption-1-semibold text-text-primary tabular-nums">
              {indexedCount}/{products.length}
            </span>
          </div>
          <Meter
            aria-label="Vector embedding coverage"
            value={indexPercent}
            maxValue={100}
            tone={indexPercent === 100 ? 'success' : 'accent'}
            size="sm"
            showValueLabel={false}
          />
          <span className="block text-caption-2-regular text-text-secondary">23 MB INT8 Embeddings</span>
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <span className="text-caption-1-medium text-text-tertiary">Inventory Value</span>
          <div className="mt-1 text-title-2-semibold text-text-primary tabular-nums">
            ${totalCatalogValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
          <span className="text-caption-1-regular text-text-secondary">Stock × unit price</span>
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <span className="text-caption-1-medium text-text-tertiary">Storage Backend</span>
          <div className="mt-1 text-headline-semibold text-text-primary">
            {catalogSource === 'mariadb' ? 'PHP + MariaDB' : 'Offline IndexedDB'}
          </div>
          <button
            type="button"
            onClick={() => setShowDataSourcePanel((v) => !v)}
            className="mt-0.5 text-caption-1-semibold text-accent-500 hover:underline"
          >
            {showDataSourcePanel ? 'Hide settings' : 'Configure source'}
          </button>
        </div>
      </div>
        </AccordionItem>
      </Accordion>

      {/* Main Search Workspace — card chrome matching Chat/Docs system */}
      <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-6">
        <div className="-mx-4 -mt-4 mb-4 flex flex-wrap items-start justify-between gap-3 rounded-t-2xl border-b border-separator-border bg-background-secondary-default px-4 py-3 sm:-mx-6 sm:-mt-6 sm:rounded-t-3xl sm:px-6">
          <div>
            <h2 className="text-title-2-semibold text-text-primary">Smart Semantic Product Search</h2>
            <p className="mt-0.5 text-body-regular text-text-secondary">
              Search by meaning instead of exact keywords — powered by a 23 MB Web Worker model.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {modelReady && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-caption-1-semibold text-emerald-500">
                  <RiCheckLine className="size-3.5" />
                  Ready ({activeDevice?.toUpperCase()})
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleStopOrUnload('unloaded')}
                  className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-semibold text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary disabled:opacity-50"
                >
                  <RiShutDownLine className="size-3.5" />
                  Unload
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowDataSourcePanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1 text-caption-1-semibold text-text-secondary hover:text-text-primary"
            >
              {catalogSource === 'mariadb' ? (
                <RiServerLine className="size-3.5" />
              ) : (
                <RiDatabase2Line className="size-3.5" />
              )}
              {catalogSource === 'mariadb' ? 'MariaDB + Offline' : 'Offline IndexedDB'}
            </button>
            <Dropdown>
              <DropdownTrigger
                aria-label="Catalog options menu"
                className="inline-flex size-8 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary"
              >
                <RiMore2Fill className="size-4" />
              </DropdownTrigger>
              <DropdownPopover aria-label="Catalog actions" placement="bottom end">
                <DropdownGroup label="Catalog Management">
                  <DropdownItem onSelect={() => setShowAddForm((v) => !v)}>
                    <span>{showAddForm ? 'Close Add Product Form' : 'Add Product Item'}</span>
                  </DropdownItem>
                  <DropdownItem onSelect={() => importFileRef.current?.click()}>
                    <span>Import CSV / Excel / JSON</span>
                  </DropdownItem>
                  <DropdownItem onSelect={() => void handleExportCatalogCsv()}>
                    <span>Export Catalog CSV</span>
                  </DropdownItem>
                  <DropdownItem onSelect={() => setShowDataSourcePanel((v) => !v)}>
                    <span>{showDataSourcePanel ? 'Hide Data Source' : 'PHP / MariaDB Source'}</span>
                  </DropdownItem>
                </DropdownGroup>
                <DropdownDivider />
                <DropdownGroup label="Engine & Demo">
                  <DropdownItem onSelect={() => void handleResetCatalog()}>
                    <span>Reset Demo Items</span>
                  </DropdownItem>
                  {modelReady && (
                    <DropdownItem onSelect={() => handleStopOrUnload('unloaded')}>
                      <span className="text-red-500">Unload Search Model</span>
                    </DropdownItem>
                  )}
                </DropdownGroup>
              </DropdownPopover>
            </Dropdown>
          </div>
        </div>

        {showDataSourcePanel && (
          <div className="mt-4 rounded-2xl border border-separator-border bg-background-secondary-default p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                Catalog Storage Source
                <select
                  value={catalogSource}
                  onChange={(e) => setCatalogSource(e.target.value as CatalogSource)}
                  className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                >
                  <option value="local">Offline Demo (Browser IndexedDB)</option>
                  <option value="mariadb">PHP + MariaDB Backend (with Offline Fallback)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
                PHP Products API URL
                <input
                  value={phpApiUrl}
                  onChange={(e) => setPhpApiUrl(e.target.value)}
                  className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setCatalogSource('mariadb');
                  void handleSyncMariaDB(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-background-primary-default px-3 py-1.5 text-caption-1-semibold text-text-primary border border-border-button-default hover:bg-background-primary-hover"
              >
                <RiRefreshLine className="size-3.5" />
                Sync from MariaDB Now
              </button>
              {onOpenSetupWizard && (
                <button
                  type="button"
                  onClick={onOpenSetupWizard}
                  className="text-caption-1-semibold text-accent-500 hover:underline"
                >
                  Open MariaDB Setup Wizard →
                </button>
              )}
            </div>
          </div>
        )}

        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 focus-within:ring-2 focus-within:ring-border-focus-ring">
            <input
              type="text"
              dir={
                settings.voiceLang.startsWith('ur') || settings.voiceLang.startsWith('ar')
                  ? 'auto'
                  : 'ltr'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                settings.voiceLang.startsWith('ur')
                  ? 'اردو یا انگریزی میں بولیں یا لکھیں...'
                  : "Describe what you need, e.g. 'gear for a freezing warehouse'..."
              }
              className="min-w-0 flex-1 bg-transparent py-2.5 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none"
            />
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  voiceLang: settings.voiceLang.startsWith('ur') ? 'en-US' : 'ur-PK',
                })
              }
              title="Toggle voice language between Urdu (ur-PK) and English (en-US)"
              className="shrink-0 rounded-lg border border-border-button-default bg-background-primary-default px-2 py-1 text-caption-2-semibold text-text-secondary hover:text-text-primary"
            >
              {VOICE_LANGUAGES.find((v) => v.code === settings.voiceLang)?.shortLabel ?? 'UR'}
            </button>
            <button
              type="button"
              onClick={handleToggleVoiceSearch}
              aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
              title={`Voice search (${settings.voiceLang})`}
              className={
                isListening
                  ? 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-status-rose-background text-status-rose-text animate-pulse'
                  : 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-background-primary-default hover:text-accent-500'
              }
            >
              {isListening ? <Square className="size-4 fill-current" /> : <Mic className="size-4" />}
            </button>
          </div>
          {isBusy ? (
            <button
              type="button"
              onClick={() => handleStopOrUnload('stopped')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-status-rose-text/35 bg-status-rose-background px-4 py-2.5 text-body-2-semibold text-status-rose-text hover:brightness-105"
            >
              <RiStopFill className="size-4" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!query.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-5 py-2.5 text-body-2-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06] disabled:opacity-50"
            >
              <RiSearchLine className="size-4" />
              Search
            </button>
          )}
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-caption-1-medium text-text-tertiary">Try:</span>
          {QUICK_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isBusy}
              onClick={() => void runSearch(q)}
              className="rounded-full border border-border-button-default bg-background-secondary-default px-3 py-1 text-caption-1-medium text-text-secondary transition hover:border-accent-500 hover:text-text-primary disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {isBusy && (
          <div className="mt-4">
            <ProgressPanel
              progress={progress}
              fallbackLabel={status || 'Indexing & searching'}
              variant="wave"
              stopLabel="Stop"
              onStop={() => handleStopOrUnload('stopped')}
            />
          </div>
        )}

        {!isBusy && status && (
          <AlertBanner
            tone={
              status.toLowerCase().includes('error') || status.toLowerCase().includes('failed')
                ? 'error'
                : status.toLowerCase().includes('unloaded') || status.toLowerCase().includes('stopped')
                  ? 'warning'
                  : 'info'
            }
            title={status}
            className="mt-3"
          />
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <input
            ref={importFileRef}
            type="file"
            accept=".csv,.json,.xlsx,.xls,.ods"
            onChange={(e) => void handleImportCatalogFile(e)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={showAddForm}
              onClick={() => setShowAddForm((v) => !v)}
              className={
                showAddForm
                  ? 'inline-flex items-center gap-1.5 rounded-xl border border-accent-500/50 bg-accent-500/15 px-3 py-1.5 text-caption-1-semibold text-text-primary shadow-xs'
                  : 'inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover'
              }
            >
              <RiAddLine className="size-4" />
              {showAddForm ? 'Cancel' : 'Add Product'}
            </button>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
            >
              Import CSV / Excel / JSON
            </button>
            <button
              type="button"
              onClick={() => void handleExportCatalogCsv()}
              disabled={products.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover disabled:opacity-50"
            >
              Export Catalog CSV
            </button>
          </div>
          {results.length > 0 && onUseResultsInChat && (
            <button
              type="button"
              onClick={handleSendToChat}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3.5 py-1.5 text-caption-1-semibold text-text-white shadow-nav-selected hover:brightness-[1.06]"
            >
              <RiSparkling2Line className="size-4" />
              Ask AI About Results
            </button>
          )}
        </div>

        {showAddForm && (
          <form
            className="mt-4 flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-4"
            onSubmit={(e) => void handleAddProduct(e)}
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                placeholder="Product name *"
                required
                value={newItem.name}
                onChange={(e) => setNewItem((s) => ({ ...s, name: e.target.value }))}
              />
              <input
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                placeholder="Category"
                value={newItem.category}
                onChange={(e) => setNewItem((s) => ({ ...s, category: e.target.value }))}
              />
              <input
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                placeholder="SKU (optional)"
                value={newItem.sku}
                onChange={(e) => setNewItem((s) => ({ ...s, sku: e.target.value }))}
              />
              <input
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
                type="number"
                step="0.01"
                placeholder="Price ($)"
                value={newItem.price}
                onChange={(e) => setNewItem((s) => ({ ...s, price: e.target.value }))}
              />
            </div>
            <input
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              placeholder="Short description (used for semantic search) *"
              required
              value={newItem.description}
              onChange={(e) => setNewItem((s) => ({ ...s, description: e.target.value }))}
            />
            <div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white"
              >
                Save Product
              </button>
            </div>
          </form>
        )}

        {results.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {results.map((item) => {
              const pct = Math.max(0, Math.min(100, Math.round(item.score * 100)));
              const matchColor = pct >= 65 ? 'lime' : pct >= 40 ? 'blue' : 'yellow';
              const stockColor = item.stock <= 0 ? 'rose' : item.stock <= 10 ? 'yellow' : 'lime';
              const stockLabel =
                item.stock <= 0
                  ? 'Out of stock'
                  : item.stock <= 10
                    ? `Low stock (${item.stock})`
                    : `${item.stock} in stock`;

              return (
                <article
                  key={item.id ?? item.sku}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border-button-default bg-background-secondary-default p-4 transition hover:border-accent-500/45"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-headline-semibold text-text-primary leading-snug">
                        {item.name}
                      </h3>
                      <div className="flex shrink-0 items-center gap-1">
                        <Chip variant="caption" color={matchColor} className="tabular-nums">
                          {pct}% match
                        </Chip>
                        <Dropdown>
                          <DropdownTrigger
                            aria-label={`Actions for ${item.name}`}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-text-tertiary hover:bg-background-primary-default hover:text-text-primary"
                          >
                            <RiMore2Fill className="size-4" />
                          </DropdownTrigger>
                          <DropdownPopover aria-label="Product actions" placement="bottom end" variant="compact">
                            {onUseResultsInChat && (
                              <DropdownItem
                                onSelect={() =>
                                  onUseResultsInChat(
                                    `Product reference:\n- ${item.name} (SKU: ${item.sku}, Category: ${item.category}, Price: $${item.price.toFixed(2)}, Stock: ${item.stock}): ${item.description}`
                                  )
                                }
                              >
                                <span>Cite in AI Chat</span>
                              </DropdownItem>
                            )}
                            <DropdownItem
                              onSelect={() => {
                                void navigator.clipboard
                                  .writeText(`${item.name} (${item.sku}) - $${item.price.toFixed(2)} · Stock: ${item.stock}\n${item.description}`)
                                  .then(() => toast.success(`Copied ${item.sku} specs`))
                                  .catch(() => {});
                              }}
                            >
                              <span>Copy SKU &amp; Specs</span>
                            </DropdownItem>
                            <DropdownItem onSelect={() => void runSearch(item.category)}>
                              <span>Find Similar in {item.category}</span>
                            </DropdownItem>
                          </DropdownPopover>
                        </Dropdown>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip variant="caption" color="purple">
                        {item.category}
                      </Chip>
                      <Chip variant="caption" color="soft" className="font-mono">
                        {item.sku}
                      </Chip>
                      <Chip variant="caption" color={stockColor}>
                        {stockLabel}
                      </Chip>
                    </div>

                    <p className="text-body-2-regular leading-relaxed text-text-secondary">
                      {item.description}
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-separator-border pt-2.5">
                    <Meter
                      aria-label={`Semantic relevance for ${item.name}`}
                      value={pct}
                      maxValue={100}
                      tone={pct >= 65 ? 'success' : pct >= 40 ? 'accent' : 'warning'}
                      size="sm"
                      showValueLabel={false}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-title-3-semibold text-text-primary tabular-nums">
                        ${item.price.toFixed(2)}
                      </strong>
                      {onUseResultsInChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onUseResultsInChat(
                              `Product reference:\n- ${item.name} (SKU: ${item.sku}, Category: ${item.category}, Price: $${item.price.toFixed(2)}, Stock: ${item.stock}): ${item.description}`
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-1-semibold text-accent-500 hover:border-accent-500 hover:bg-background-primary-hover"
                        >
                          <RiSparkling2Line className="size-3.5" />
                          Cite in Chat
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-border-button-default bg-background-secondary-default/50 p-4">
            <div className="flex items-center gap-2 text-body-2-medium text-text-secondary">
              <RiArchiveLine className="size-4 text-accent-500" />
              <span>
                {products.length} products stored locally — click any quick search chip above to run semantic vector matching.
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
