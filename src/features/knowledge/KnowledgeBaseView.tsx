import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RiAddLine,
  RiBookOpenLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiFileTextLine,
  RiFileUploadLine,
  RiMore2Fill,
  RiSearchLine,
  RiShutDownLine,
  RiSparkling2Line,
  RiStopFill,
  RiUploadCloud2Line,
} from '@remixicon/react';
import { Camera, Check, Copy, ExternalLink, FileText, Globe, Mic, Sparkles, Square } from 'lucide-react';
import { Accordion, AccordionItem } from '@/components/base/accordion/accordion';
import {
  Dropdown,
  DropdownDivider,
  DropdownItem,
  DropdownPopover,
  DropdownTrigger,
} from '@/components/base/dropdown/dropdown';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Chip, type ChipColor } from '@/shared/ui/boardui/chip';
import { Meter } from '@/shared/ui/boardui/meter';
import { SegmentedControl, SegmentedControlItem } from '@/shared/ui/boardui/segmented-control';
import { useAppSettings } from '@/app/AppSettingsContext';
import {
  addKnowledgeDocument,
  clearKnowledgeBase,
  cosineSimilarity,
  db,
  deleteKnowledgeDocument,
  type KnowledgeChunk,
  type KnowledgeDoc,
} from '@/services/db/database';
import {
  ALL_SUPPORTED_DOCUMENT_ACCEPT,
  chunkText,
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
import { cx } from '@/utils/cx';
import { ProgressPanel } from '@/shared/ui/progress-panel';
import { toast } from '@/shared/ui/boardui/toast';

interface ScoredChunk extends KnowledgeChunk {
  score: number;
}

interface KnowledgeBaseProps {
  preferWebGPU: boolean;
  onUseContextInChat?: (context: string) => void;
  onKnowledgeUpdated?: () => void;
}

export default function KnowledgeBaseView({
  preferWebGPU,
  onUseContextInChat,
  onKnowledgeUpdated,
}: KnowledgeBaseProps) {
  const { settings, updateSettings } = useAppSettings();
  const [isListening, setIsListening] = useState(false);
  const voiceStopRef = useRef<(() => void) | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [docSearchFilter, setDocSearchFilter] = useState('');
  const [inspectorTab, setInspectorTab] = useState<'text' | 'chunks'>('text');
  const [copiedDocText, setCopiedDocText] = useState(false);
  const [query, setQuery] = useState(() => {
    try {
      return sessionStorage.getItem('browser_ai_kb_query') || '';
    } catch {
      return '';
    }
  });
  const [results, setResults] = useState<ScoredChunk[]>([]);

  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState(() => {
    try {
      return sessionStorage.getItem('browser_ai_kb_note_title') || '';
    } catch {
      return '';
    }
  });
  const [noteBody, setNoteBody] = useState(() => {
    try {
      return sessionStorage.getItem('browser_ai_kb_note_body') || '';
    } catch {
      return '';
    }
  });

  const [showUrlForm, setShowUrlForm] = useState(false);
  const [urlTitle, setUrlTitle] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [activeDevice, setActiveDevice] = useState<'webgpu' | 'wasm' | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const pendingQueryRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem('browser_ai_kb_query', query);
      sessionStorage.setItem('browser_ai_kb_note_title', noteTitle);
      sessionStorage.setItem('browser_ai_kb_note_body', noteBody);
    } catch {
      // Ignore storage errors
    }
  }, [query, noteTitle, noteBody]);

  const refreshLibrary = useCallback(async () => {
    const [dList, cList] = await Promise.all([
      db.knowledgeDocs.orderBy('createdAt').reverse().toArray(),
      db.knowledgeChunks.toArray(),
    ]);
    setDocs(dList);
    setChunks(cList);
    setSelectedDocId((curr) =>
      curr && dList.some((d) => d.id === curr) ? curr : dList[0]?.id ?? null
    );
    onKnowledgeUpdated?.();
    return { dList, cList };
  }, [onKnowledgeUpdated]);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const scoreChunks = useCallback(async (queryEmbedding: number[]) => {
    const allChunks = await db.knowledgeChunks.toArray();
    setChunks(allChunks);

    const scored: ScoredChunk[] = allChunks
      .map((c) => ({
        ...c,
        score: c.embedding ? cosineSimilarity(queryEmbedding, c.embedding) : 0,
      }))
      .sort((a, b) => b.score - a.score);

    setResults(scored.slice(0, 6));
    setIsBusy(false);
    setStatus(`Found top passages across ${allChunks.length} Knowledge Base chunks.`);
  }, []);

  const indexMissingChunks = useCallback(async () => {
    const allChunks = await db.knowledgeChunks.toArray();
    const missing = allChunks.filter((c) => !c.embedding || c.embedding.length === 0);

    if (missing.length === 0) {
      if (pendingQueryRef.current) {
        const q = pendingQueryRef.current;
        pendingQueryRef.current = null;
        setStatus('Searching Knowledge Base...');
        workerRef.current?.postMessage({ type: 'embed', payload: { text: q } });
      } else {
        setIsBusy(false);
        setStatus('All Knowledge Base chunks are indexed!');
      }
      return;
    }

    setStatus(`Indexing ${missing.length} Knowledge Base chunks...`);
    workerRef.current?.postMessage({
      type: 'embedBatch',
      payload: {
        items: missing
          .filter((c): c is KnowledgeChunk & { id: number } => typeof c.id === 'number')
          .map((c) => ({ id: c.id, text: `${c.docTitle}: ${c.text}` })),
      },
    });
  }, []);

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
        await indexMissingChunks();
      } else if (type === 'batchProgress') {
        const snap = payload as ProgressSnapshot;
        setProgress(snap);
        setStatus(snap.phaseLabel);
      } else if (type === 'batchResult') {
        const updates: Array<{ id: number; embedding: number[] }> = payload.results;
        await db.transaction('rw', db.knowledgeChunks, async () => {
          for (const entry of updates) {
            await db.knowledgeChunks.update(entry.id, { embedding: entry.embedding });
          }
        });
        await refreshLibrary();
        if (pendingQueryRef.current) {
          const q = pendingQueryRef.current;
          pendingQueryRef.current = null;
          setStatus('Matching relevant passages...');
          worker.postMessage({ type: 'embed', payload: { text: q } });
        } else {
          setIsBusy(false);
          setStatus(`Indexed ${updates.length} Knowledge Base chunks.`);
        }
      } else if (type === 'embeddingResult') {
        await scoreChunks(payload.embedding);
      } else if (type === 'error') {
        pendingQueryRef.current = null;
        setIsBusy(false);
        setStatus(`Error: ${payload}`);
      }
    };

    workerRef.current = worker;
    return worker;
  }, [indexMissingChunks, refreshLibrary, scoreChunks]);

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
          }
        }
        setQuery(searchInput);
        void handleSearch(searchInput);
      },
      onError: (msg) => {
        setIsListening(false);
        voiceStopRef.current = null;
        toast.error('Voice search', { description: msg });
      },
      onEnd: () => {
        setIsListening(false);
        voiceStopRef.current = null;
      },
    });
  };

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    let addedDocs = 0;
    let addedChunks = 0;
    const errors: string[] = [];

    for (const file of files) {
      try {
        const text = await readUploadedFileAsText(file, {
          ocrLang: settings.ocrLang,
          onStatus: (m) => setStatus(m),
        });
        const parsedChunks = chunkText(text);
        if (parsedChunks.length === 0) {
          errors.push(`"${file.name}" was empty.`);
          continue;
        }
        const ext = file.name.split('.').pop()?.toUpperCase() || 'TEXT';
        await addKnowledgeDocument(file.name, ext, file.size, parsedChunks);
        addedDocs += 1;
        addedChunks += parsedChunks.length;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    await refreshLibrary();

    if (errors.length > 0 && addedDocs === 0) {
      setStatus(errors.join(' '));
      return;
    }

    const summary = `Uploaded ${addedDocs} document(s) (${addedChunks} chunks).${errors.length ? ` Skipped: ${errors.join(' ')}` : ''}`;
    setStatus(summary);

    if (modelReady && addedChunks > 0) {
      setIsBusy(true);
      await indexMissingChunks();
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim()) return;
    const parsedChunks = chunkText(noteBody);
    await addKnowledgeDocument(
      noteTitle.trim(),
      'NOTE',
      new Blob([noteBody]).size,
      parsedChunks
    );
    setNoteTitle('');
    setNoteBody('');
    setShowNoteForm(false);
    await refreshLibrary();
    setStatus(`Saved note "${noteTitle.trim()}" (${parsedChunks.length} chunk(s)).`);
    if (modelReady) {
      setIsBusy(true);
      await indexMissingChunks();
    }
  };

  const handleAddFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlValue.trim();
    if (!raw || isFetchingUrl) return;
    let parsed: URL;
    try {
      parsed = new URL(raw);
      if (!/^https?:$/.test(parsed.protocol)) throw new Error('Only http/https URLs are supported.');
    } catch {
      setStatus('Enter a valid http(s) URL, e.g. https://example.com/policy');
      toast.error('Invalid URL');
      return;
    }
    setIsFetchingUrl(true);
    try {
      const res = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(20000),
        headers: { Accept: 'text/html,text/plain,text/markdown;q=0.9,*/*;q=0.5' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const extracted = (doc.body?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120000);
      if (!extracted) throw new Error('No readable text found at that URL (the page may block bots/CORS).');
      const title =
        urlTitle.trim() ||
        doc.title.trim() ||
        parsed.pathname.split('/').filter(Boolean).pop() ||
        parsed.hostname;
      const parsedChunks = chunkText(extracted);
      await addKnowledgeDocument(title, 'URL', extracted.length, parsedChunks, parsed.toString());
      setUrlTitle('');
      setUrlValue('');
      setShowUrlForm(false);
      await refreshLibrary();
      setStatus(`Added "${title}" (${parsedChunks.length} chunk(s)) with an online source link.`);
      if (modelReady) {
        setIsBusy(true);
        await indexMissingChunks();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`Could not add from URL: ${msg}. If the site blocks CORS, download the file and use Upload instead.`);
      toast.error('Add from URL failed', { description: msg });
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleIndexAll = async () => {
    if (chunks.length === 0) return;
    setIsBusy(true);
    const worker = ensureWorker();
    if (!modelReady) {
      setStatus(`Loading ${EMBEDDING_MODEL.approxSizeLabel} embedding model...`);
      worker.postMessage({ type: 'loadModel', payload: { preferWebGPU } });
      return;
    }
    await indexMissingChunks();
  };

  const runInstantChunkMatches = useCallback(async (trimmed: string) => {
    const allChunks = await db.knowledgeChunks.toArray();
    const tokens = trimmed.toLowerCase().split(/\W+/).filter((t) => t.length >= 2);
    if (tokens.length === 0) return;
    const instant = allChunks
      .map((c) => {
        const hay = `${c.docTitle} ${c.text}`.toLowerCase();
        const hits = tokens.filter((t) => hay.includes(t)).length;
        return { ...c, score: hits > 0 ? Math.min(0.95, 0.35 + (hits / tokens.length) * 0.55) : 0 };
      })
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    if (instant.length > 0) {
      setResults(instant);
    }
  }, []);

  const handleSearch = async (textToSearch: string) => {
    const trimmed = textToSearch.trim();
    if (!trimmed || chunks.length === 0) return;

    setQuery(trimmed);
    await runInstantChunkMatches(trimmed);
    setIsBusy(true);
    const worker = ensureWorker();

    if (!modelReady) {
      pendingQueryRef.current = trimmed;
      setStatus(`Downloading ${EMBEDDING_MODEL.approxSizeLabel} model to search Knowledge Base...`);
      worker.postMessage({ type: 'loadModel', payload: { preferWebGPU } });
      return;
    }

    const unindexed = (await db.knowledgeChunks.toArray()).some((c) => !c.embedding?.length);
    if (unindexed) {
      pendingQueryRef.current = trimmed;
      await indexMissingChunks();
      return;
    }

    setStatus('Searching Knowledge Base...');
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
        ? 'Knowledge Base indexing/search stopped.'
        : 'Knowledge Base embedding model unloaded from memory.'
    );
  };

  const handleExportJson = async () => {
    const [allDocs, allChunks] = await Promise.all([
      db.knowledgeDocs.toArray(),
      db.knowledgeChunks.toArray(),
    ]);
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), docs: allDocs, chunks: allChunks }, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'knowledge-base-export.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text()) as {
        docs?: KnowledgeDoc[];
        chunks?: KnowledgeChunk[];
      };
      if (!Array.isArray(raw.docs) || !Array.isArray(raw.chunks)) {
        throw new Error('Invalid Knowledge Base JSON export.');
      }
      let imported = 0;
      for (const d of raw.docs) {
        const docChunks = raw.chunks
          .filter((c) => c.docId === d.id)
          .map((c, idx) => ({ index: c.chunkIndex ?? idx, text: c.text }));
        if (docChunks.length > 0) {
          await addKnowledgeDocument(d.title, d.fileType || 'JSON', d.sizeBytes || 0, docChunks);
          imported += 1;
        }
      }
      await refreshLibrary();
      setStatus(`Imported ${imported} Knowledge Base document(s) from JSON.`);
    } catch (err) {
      setStatus(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSendPassagesToChat = () => {
    if (!onUseContextInChat || results.length === 0) return;
    const summary = results
      .slice(0, 4)
      .map((r) => `[${r.docTitle} #${r.chunkIndex + 1} (${Math.round(r.score * 100)}% match)]: ${r.text}`)
      .join('\n\n');
    onUseContextInChat(summary);
  };

  const indexedCount = chunks.filter((c) => c.embedding && c.embedding.length > 0).length;
  const indexPct = chunks.length > 0 ? Math.round((indexedCount / chunks.length) * 100) : 0;

  const docTypeChipColor = (ext: string): ChipColor => {
    const upper = ext.toUpperCase();
    if (upper === 'PDF') return 'purple';
    if (upper === 'DOCX') return 'blue';
    if (upper === 'XLSX' || upper === 'XLS' || upper === 'CSV') return 'lime';
    if (['PNG', 'JPG', 'JPEG', 'WEBP', 'BMP'].includes(upper)) return 'orange';
    return 'soft';
  };

  const filteredDocs = docs.filter((d) =>
    d.title.toLowerCase().includes(docSearchFilter.trim().toLowerCase())
  );
  const activeDoc = docs.find((d) => d.id === selectedDocId) ?? docs[0] ?? null;
  const activeDocChunks = activeDoc
    ? chunks
        .filter((c) => c.docId === activeDoc.id)
        .sort((a, b) => a.chunkIndex - b.chunkIndex)
    : [];
  const activeDocFullText = activeDocChunks.map((c) => c.text).join('\n\n');
  const activeDocIndexedCount = activeDocChunks.filter(
    (c) => c.embedding && c.embedding.length > 0
  ).length;

  return (
    <div className="flex w-full flex-col gap-3.5 sm:gap-4">
      {/* Collapsible Upload & Metrics (collapsed by default once docs exist so Reader stays top) */}
      <Accordion variant="separated" defaultExpandedKeys={[]}>
        <AccordionItem
          id="kb-kpis"
          title={`Knowledge Metrics (${docs.length} docs · ${chunks.length} chunks · ${indexPct}% indexed)`}
          description={`Active OCR Engine: ${settings.ocrLang.toUpperCase()} · Supports PDF, Word, Excel, TIFF/PNG/JPG`}
        >
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 pt-1">
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption-1-medium text-text-tertiary">Sources</span>
            <Chip variant="caption" color="blue">NotebookLM</Chip>
          </div>
          <div className="mt-1 text-title-2-semibold text-text-primary tabular-nums">{docs.length}</div>
          <span className="text-caption-1-regular text-text-secondary">Local private documents</span>
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <span className="text-caption-1-medium text-text-tertiary">Passages / Chunks</span>
          <div className="mt-1 text-title-2-semibold text-text-primary tabular-nums">{chunks.length}</div>
          <span className="text-caption-1-regular text-text-secondary">Queryable via @ in Chat</span>
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <Meter
            label="Vector Index"
            value={indexPct}
            valueLabel={`${indexedCount}/${chunks.length}`}
            tone={indexPct === 100 && chunks.length > 0 ? 'success' : 'accent'}
            size="sm"
            description="23 MB INT8 local vectors"
          />
        </div>
        <div className="rounded-xl bg-background-secondary-default p-3.5">
          <span className="text-caption-1-medium text-text-tertiary">OCR Engine</span>
          <div className="mt-1 flex items-center gap-1.5">
            <Chip variant="bold" color="orange">{settings.ocrLang.toUpperCase()}</Chip>
          </div>
          <span className="mt-1 block text-caption-1-regular text-text-secondary">PDF, Word, Excel &amp; Camera</span>
        </div>
      </div>
        </AccordionItem>

        <AccordionItem
          id="upload"
          title="Upload Documents, Camera Scan & Quick Notes"
          description="Drag & drop PDFs, TIFF/PNG/JPG (Urdu/English/Arabic OCR), Word, Excel, CSV, or code"
        >
      {/* Upload & Import Body */}
      <section className="pt-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-title-2-semibold text-text-primary">
              Knowledge Base &amp; Document Upload
            </h2>
            <p className="mt-0.5 text-body-regular text-text-secondary">
              Upload SOPs, invoices, CSVs, Markdown docs, SQL schemas, or notes — stored privately in your browser for local AI Q&amp;A.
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
                  className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1 text-caption-1-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
                >
                  <RiShutDownLine className="size-3.5" />
                  Unload
                </button>
              </>
            )}
          </div>
        </div>

        {/* Drag and Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFilesSelected(Array.from(e.dataTransfer.files));
          }}
          className={cx(
            'mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors',
            isDragging
              ? 'border-accent-500 bg-accent-500/10'
              : 'border-border-button-default bg-background-secondary-default/60'
          )}
        >
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-background-primary-default text-accent-500 shadow-xs">
            <RiUploadCloud2Line className="size-6" />
          </span>
          <div>
              <strong className="text-body-semibold text-text-primary">
                Drag &amp; drop PDFs, Office files, or Images for OCR ({settings.ocrLang.toUpperCase()})
              </strong>
              <p className="mt-0.5 text-caption-1-regular text-text-secondary">
                Supports <code>.pdf</code> (text + scanned OCR), <code>.docx</code>, <code>.xlsx</code>,{' '}
                <code>.png/.jpg/.webp</code>, <code>.csv</code>, <code>.md</code>, <code>.txt</code>, and code files
              </p>
            </div>

          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-body-2-semibold text-text-white shadow-nav-selected hover:brightness-[1.06]"
            >
              <RiFileUploadLine className="size-4" />
              Upload PDF / Docs / OCR
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3.5 py-2 text-body-2-medium text-text-primary hover:bg-background-primary-hover"
            >
              <Camera className="size-4 text-accent-500" />
              Camera Scan (OCR)
            </button>
          </div>
        </div>

        {/* Dropzone wrapper end */}
      </section>
        </AccordionItem>
      </Accordion>

      {/* Main Search & 2-Pane Document Studio */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFilesSelected(Array.from(e.dataTransfer.files));
        }}
        className={cx(
          'rounded-2xl border bg-background-primary-default p-4 shadow-card transition-colors sm:rounded-3xl sm:p-5',
          isDragging ? 'border-accent-500 ring-2 ring-accent-500/25' : 'border-border-button-default'
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ALL_SUPPORTED_DOCUMENT_ACCEPT}
          onChange={(e) => {
            void handleFilesSelected(e.target.files ? Array.from(e.target.files) : []);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            void handleFilesSelected(e.target.files ? Array.from(e.target.files) : []);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={importJsonRef}
          type="file"
          accept=".json"
          onChange={(e) => void handleImportJson(e)}
          className="hidden"
        />
        <div className="-mx-4 -mt-4 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-separator-border bg-background-secondary-default px-4 py-3 sm:-mx-5 sm:-mt-5 sm:rounded-t-3xl sm:px-5">
          <div>
            <h2 className="text-title-2-semibold text-text-primary">Docs, OCR &amp; Knowledge Base</h2>
            <p className="text-caption-1-regular text-text-secondary">
              {docs.length} source(s) · {chunks.length} chunks · OCR {settings.ocrLang.toUpperCase()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3 py-1.5 text-caption-1-semibold text-text-white shadow-nav-selected hover:brightness-[1.06]"
            >
              <RiFileUploadLine className="size-3.5" />
              Upload
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
            >
              <Camera className="size-3.5 text-accent-500" />
              <span className="hidden sm:inline">Scan OCR</span>
            </button>
            <button
              type="button"
              aria-pressed={showNoteForm}
              onClick={() => {
                setShowNoteForm((v) => !v);
                setShowUrlForm(false);
              }}
              className={
                showNoteForm
                  ? 'inline-flex items-center gap-1 rounded-xl border border-accent-500/50 bg-accent-500/15 px-2.5 py-1.5 text-caption-1-semibold text-text-primary shadow-xs'
                  : 'inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover'
              }
            >
              <RiAddLine className="size-3.5" />
              <span className="hidden sm:inline">Note</span>
            </button>
            <button
              type="button"
              aria-pressed={showUrlForm}
              onClick={() => {
                setShowUrlForm((v) => !v);
                setShowNoteForm(false);
              }}
              className={
                showUrlForm
                  ? 'inline-flex items-center gap-1 rounded-xl border border-accent-500/50 bg-accent-500/15 px-2.5 py-1.5 text-caption-1-semibold text-text-primary shadow-xs'
                  : 'inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover'
              }
            >
              <Globe className="size-3.5 text-accent-500" />
              <span className="hidden sm:inline">Add URL</span>
            </button>
            <button
              type="button"
              onClick={() => importJsonRef.current?.click()}
              className="hidden items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover lg:inline-flex"
            >
              Import KB
            </button>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              disabled={docs.length === 0}
              className="hidden items-center gap-1 rounded-xl border border-border-button-default bg-background-secondary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover disabled:opacity-50 lg:inline-flex"
            >
              Export KB
            </button>
            <Dropdown>
              <DropdownTrigger
                aria-label="Knowledge base actions"
                className="inline-flex size-8 items-center justify-center rounded-xl border border-border-button-default bg-background-secondary-default text-text-secondary hover:text-text-primary"
              >
                <RiMore2Fill className="size-4" />
              </DropdownTrigger>
              <DropdownPopover aria-label="Knowledge Base options" placement="bottom end">
                {chunks.length > 0 && indexedCount < chunks.length && (
                  <DropdownItem onSelect={() => void handleIndexAll()}>
                    <span>Index {chunks.length - indexedCount} Pending Chunks</span>
                  </DropdownItem>
                )}
                <DropdownItem onSelect={() => importJsonRef.current?.click()}>
                  <span>Import KB Backup (.json)</span>
                </DropdownItem>
                {docs.length > 0 && (
                  <DropdownItem onSelect={() => void handleExportJson()}>
                    <span>Export KB Backup (.json)</span>
                  </DropdownItem>
                )}
                {modelReady && (
                  <DropdownItem onSelect={() => handleStopOrUnload('unloaded')}>
                    <span>Unload Embedding Model</span>
                  </DropdownItem>
                )}
                {docs.length > 0 && (
                  <>
                    <DropdownDivider />
                    <DropdownItem
                      onSelect={() => {
                        void clearKnowledgeBase().then(async () => {
                          setResults([]);
                          setSelectedDocId(null);
                          await refreshLibrary();
                          setStatus('Cleared all Knowledge Base documents.');
                        });
                      }}
                    >
                      <span className="text-status-rose-text font-medium">Clear All Documents</span>
                    </DropdownItem>
                  </>
                )}
              </DropdownPopover>
            </Dropdown>
          </div>
        </div>

        {/* Add-from-URL Form (creates a record WITH a real online source link) */}
        {showUrlForm && (
          <form
            onSubmit={(e) => void handleAddFromUrl(e)}
            className="mt-3.5 flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-4"
          >
            <input
              value={urlTitle}
              onChange={(e) => setUrlTitle(e.target.value)}
              placeholder="Title (optional — uses page title when blank)"
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            />
            <input
              required
              type="url"
              inputMode="url"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              placeholder="https://example.com/policy-or-article"
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isFetchingUrl || !urlValue.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white shadow-nav-selected disabled:opacity-50"
              >
                <Globe className="size-3.5" />
                {isFetchingUrl ? 'Fetching…' : 'Fetch & Save with Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowUrlForm(false)}
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-caption-1-medium text-text-secondary"
              >
                Cancel
              </button>
              <span className="text-caption-2-regular text-text-tertiary">
                Pages that block CORS/bots need Upload instead — the link is always the real source URL.
              </span>
            </div>
          </form>
        )}

        {/* Paste Text Note Form */}
        {showNoteForm && (
          <form
            onSubmit={(e) => void handleSaveNote(e)}
            className="mt-3.5 flex flex-col gap-3 rounded-2xl border border-separator-border bg-background-secondary-default p-4"
          >
            <input
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Document title (e.g. Company Refund Policy 2026) *"
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            />
            <textarea
              required
              rows={4}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Paste your documentation, policy, invoice notes, or FAQ here..."
              className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-caption-1-semibold text-text-white"
              >
                Save to Knowledge Base
              </button>
              <button
                type="button"
                onClick={() => setShowNoteForm(false)}
                className="rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-caption-1-medium text-text-secondary"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Index & Search Bar */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSearch(query);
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
                disabled={chunks.length === 0}
                placeholder={
                  chunks.length > 0
                    ? settings.voiceLang.startsWith('ur')
                      ? 'دستاویزات میں اردو یا انگریزی میں تلاش کریں...'
                      : 'Ask or search your uploaded files by meaning...'
                    : 'Upload a PDF, image, Word/Excel, or text file first...'
                }
                className="min-w-0 flex-1 bg-transparent py-2 text-body-regular text-text-primary placeholder:text-text-placeholder outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={chunks.length === 0}
                onClick={() =>
                  updateSettings({
                    voiceLang: settings.voiceLang.startsWith('ur') ? 'en-US' : 'ur-PK',
                  })
                }
                title="Toggle voice language between Urdu (ur-PK) and English (en-US)"
                className="shrink-0 rounded-lg border border-border-button-default bg-background-primary-default px-2 py-1 text-caption-2-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
              >
                {VOICE_LANGUAGES.find((v) => v.code === settings.voiceLang)?.shortLabel ?? 'UR'}
              </button>
              <button
                type="button"
                disabled={chunks.length === 0}
                onClick={handleToggleVoiceSearch}
                aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
                className={
                  isListening
                    ? 'inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-status-rose-background text-status-rose-text animate-pulse'
                    : 'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-background-primary-default hover:text-accent-500 disabled:opacity-40'
                }
              >
                {isListening ? <Square className="size-4 fill-current" /> : <Mic className="size-4" />}
              </button>
            </div>
            {isBusy ? (
              <button
                type="button"
                onClick={() => handleStopOrUnload('stopped')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-status-rose-text/35 bg-status-rose-background px-4 py-2 text-body-2-semibold text-status-rose-text"
              >
                <RiStopFill className="size-4" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!query.trim() || chunks.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-body-2-semibold text-text-white shadow-nav-selected disabled:opacity-50"
              >
                <RiSearchLine className="size-4" />
                Search Docs
              </button>
            )}
          </form>

          {chunks.length > 0 && indexedCount < chunks.length && !isBusy && (
            <button
              type="button"
              onClick={() => void handleIndexAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2 text-body-2-semibold text-text-primary hover:bg-background-secondary-hover"
            >
              <RiSparkling2Line className="size-4 text-accent-500" />
              Index {chunks.length - indexedCount} Chunks
            </button>
          )}
        </div>

        {isBusy && (
          <div className="mt-3">
            <ProgressPanel
              progress={progress}
              fallbackLabel={status || 'Processing Knowledge Base'}
              variant="stars"
              stopLabel="Stop"
              onStop={() => handleStopOrUnload('stopped')}
            />
          </div>
        )}

        {!isBusy && status && (
          <div className="mt-3">
            <AlertBanner
              tone={status.toLowerCase().includes('error') || status.toLowerCase().includes('skipped') ? 'warning' : 'info'}
              title={status}
              onDismiss={() => setStatus('')}
            />
          </div>
        )}

        {/* Matching Passages */}
        {results.length > 0 && (
          <div className="mt-5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-headline-semibold text-text-primary">Top Matching Passages</h3>
              {onUseContextInChat && (
                <button
                  type="button"
                  onClick={handleSendPassagesToChat}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3.5 py-1.5 text-caption-1-semibold text-text-white shadow-nav-selected"
                >
                  <RiSparkling2Line className="size-4" />
                  Cite Passages in AI Chat
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {results.map((r) => {
                const pct = Math.round(r.score * 100);
                const originDoc = docs.find((d) => d.id === r.docId);
                return (
                  <div
                    key={r.id ?? `${r.docId}-${r.chunkIndex}`}
                    className="flex flex-col rounded-2xl border border-separator-border bg-background-secondary-default p-3.5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(r.docId);
                          setInspectorTab('chunks');
                        }}
                        title="Open this record in the inspector"
                        className="min-w-0 text-left text-caption-1-semibold text-text-primary hover:text-accent-500 hover:underline"
                      >
                        <span className="block truncate">{r.docTitle}</span>
                        <span className="block text-caption-2-medium text-text-tertiary">
                          Section #{r.chunkIndex + 1} · click to open record
                        </span>
                      </button>
                      <Chip
                        variant="caption"
                        color={pct >= 65 ? 'lime' : pct >= 40 ? 'blue' : 'soft'}
                      >
                        {pct}% match
                      </Chip>
                    </div>
                    <p
                      dir="auto"
                      className="mt-2 flex-1 whitespace-pre-wrap break-words text-body-2-regular leading-relaxed text-text-secondary"
                    >
                      {r.text}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-separator-border/70 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocId(r.docId);
                          setInspectorTab('chunks');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-button-default bg-background-primary-default px-2 py-1 text-caption-2-semibold text-text-secondary transition hover:border-accent-500/50 hover:text-text-primary"
                      >
                        <FileText className="size-3" />
                        Open record
                      </button>
                      {originDoc?.sourceUrl && (
                        <a
                          href={originDoc.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-accent-500/35 bg-accent-500/10 px-2 py-1 text-caption-2-semibold text-accent-500 transition hover:bg-accent-500/20"
                        >
                          <Globe className="size-3" />
                          Open online
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(r.text)
                            .then(() => toast.success('Passage copied'))
                            .catch(() => {});
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-caption-2-medium text-text-tertiary transition hover:bg-background-primary-hover hover:text-text-primary"
                      >
                        <Copy className="size-3" />
                        Copy passage
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2-Pane Document Studio (Left: Source List | Right: Extracted OCR & Chunk Inspector) */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Source List */}
          <div className="flex flex-col gap-2.5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-headline-semibold text-text-primary">
                Source Library ({docs.length})
              </h3>
              {docs.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearKnowledgeBase();
                    setResults([]);
                    setSelectedDocId(null);
                    await refreshLibrary();
                    setStatus('Cleared all Knowledge Base documents.');
                  }}
                  className="inline-flex items-center gap-1 text-caption-1-medium text-status-rose-text hover:underline"
                >
                  <RiDeleteBinLine className="size-3.5" />
                  Clear All
                </button>
              )}
            </div>

            {docs.length > 2 && (
              <input
                type="text"
                value={docSearchFilter}
                onChange={(e) => setDocSearchFilter(e.target.value)}
                placeholder="Filter sources by title..."
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary placeholder:text-text-placeholder outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            )}

            {docs.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-border-button-default bg-background-secondary-default/40 p-4 text-body-2-regular text-text-secondary">
                <RiBookOpenLine className="size-5 shrink-0 text-accent-500" />
                <span>
                  No sources uploaded yet. Upload PDFs, Word/Excel files, camera scans, or notes above.
                </span>
              </div>
            ) : (
              <div className="max-h-[460px] space-y-2 overflow-y-auto pr-0.5">
                {filteredDocs.map((doc) => {
                  const isSelected = activeDoc?.id === doc.id;
                  const docIndexed = chunks
                    .filter((c) => c.docId === doc.id)
                    .every((c) => c.embedding && c.embedding.length > 0);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedDocId(doc.id ?? null)}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-current={isSelected ? 'true' : undefined}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedDocId(doc.id ?? null);
                      }}
                      className={cx(
                        'relative flex cursor-pointer items-start justify-between gap-2.5 rounded-2xl border p-3 transition-colors',
                        isSelected
                          ? 'border-accent-500 bg-accent-500/15 shadow-xs'
                          : 'border-separator-border bg-background-secondary-default hover:border-border-button-hover'
                      )}
                    >
                      {isSelected && (
                        <span aria-hidden className="absolute inset-y-2 start-0 w-1 rounded-full bg-accent-500" />
                      )}
                      <div className="flex min-w-0 items-start gap-2.5">
                        <FileText className="mt-0.5 size-4.5 shrink-0 text-accent-500" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 text-body-2-semibold text-text-primary">
                            <span className="truncate">{doc.title}</span>
                            {isSelected && (
                              <span className="shrink-0 rounded bg-accent-500 px-1 py-px text-[10px] font-bold leading-tight text-white">
                                OPEN
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip variant="caption" color={docTypeChipColor(doc.fileType)}>
                              {doc.fileType}
                            </Chip>
                            <Chip variant="caption" color={docIndexed ? 'lime' : 'yellow'}>
                              {docIndexed ? 'Indexed' : 'Pending Index'}
                            </Chip>
                            <span className="text-caption-2-regular text-text-tertiary">
                              {(doc.sizeBytes / 1024).toFixed(1)} KB · {doc.chunkCount} chunks
                            </span>
                            {doc.sourceUrl && (
                              <a
                                href={doc.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                title={doc.sourceUrl}
                                className="inline-flex items-center gap-1 rounded-md bg-accent-500/10 px-1.5 py-0.5 text-caption-2-semibold text-accent-500 transition hover:bg-accent-500/20"
                              >
                                <Globe className="size-3" aria-hidden />
                                Online record
                                <ExternalLink className="size-3" aria-hidden />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                      <div
                        className="shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Dropdown>
                          <DropdownTrigger
                            aria-label={`Actions for ${doc.title}`}
                            className="inline-flex size-8 items-center justify-center rounded-lg text-text-tertiary hover:bg-background-primary-hover hover:text-text-primary"
                          >
                            <RiMore2Fill className="size-4" />
                          </DropdownTrigger>
                          <DropdownPopover aria-label="Document actions" placement="bottom end" variant="compact">
                            {onUseContextInChat && (
                              <DropdownItem
                                onSelect={() => {
                                  const txt = chunks
                                    .filter((c) => c.docId === doc.id)
                                    .sort((a, b) => a.chunkIndex - b.chunkIndex)
                                    .map((c) => c.text)
                                    .join('\n\n')
                                    .slice(0, 3200);
                                  onUseContextInChat(`@${doc.title} (${doc.fileType}):\n\n${txt}`);
                                }}
                              >
                                <span>Ask AI (@{doc.title.slice(0, 22)})</span>
                              </DropdownItem>
                            )}
                            <DropdownItem
                              onSelect={() => {
                                const txt = chunks
                                  .filter((c) => c.docId === doc.id)
                                  .sort((a, b) => a.chunkIndex - b.chunkIndex)
                                  .map((c) => c.text)
                                  .join('\n\n');
                                void navigator.clipboard
                                  .writeText(txt)
                                  .then(() => toast.success(`Copied text from "${doc.title}"`))
                                  .catch(() => {});
                              }}
                            >
                              <span>Copy Extracted Text</span>
                            </DropdownItem>
                            <DropdownItem
                              onSelect={() => {
                                const txt = chunks
                                  .filter((c) => c.docId === doc.id)
                                  .sort((a, b) => a.chunkIndex - b.chunkIndex)
                                  .map((c) => c.text)
                                  .join('\n\n');
                                const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `${doc.title.replace(/\.[^.]+$/, '')}.txt`;
                                a.click();
                                URL.revokeObjectURL(url);
                              }}
                            >
                              <span>Download Extracted (.txt)</span>
                            </DropdownItem>
                            {doc.sourceUrl && (
                              <DropdownItem
                                onSelect={() => {
                                  window.open(doc.sourceUrl, '_blank', 'noopener,noreferrer');
                                }}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Globe className="size-3.5" aria-hidden />
                                  Open online source
                                  <ExternalLink className="size-3" aria-hidden />
                                </span>
                              </DropdownItem>
                            )}
                            <DropdownDivider />
                            <DropdownItem
                              onSelect={() => {
                                if (typeof doc.id === 'number') {
                                  void deleteKnowledgeDocument(doc.id).then(async () => {
                                    setResults([]);
                                    await refreshLibrary();
                                    toast.info(`Deleted "${doc.title}"`);
                                  });
                                }
                              }}
                            >
                              <span className="text-red-500">Delete Document</span>
                            </DropdownItem>
                          </DropdownPopover>
                        </Dropdown>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Workspace: Extracted OCR / Document Reader & Chunk Inspector */}
          <div className="flex min-h-[380px] flex-col rounded-2xl border border-separator-border bg-background-secondary-default p-4 lg:col-span-7">
            {!activeDoc ? (
              <div className="m-auto flex max-w-sm flex-col items-center gap-2 text-center">
                <RiFileTextLine className="size-8 text-text-tertiary" />
                <div className="text-body-semibold text-text-primary">Document &amp; OCR Inspector</div>
                <p className="text-caption-1-regular text-text-secondary">
                  Select any PDF, Word, Excel, image OCR scan, or note on the left to inspect its extracted text, copy passages, or cite it directly in Chat.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-separator-border pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-headline-semibold text-text-primary">
                        {activeDoc.title}
                      </h4>
                      <Chip variant="caption" color={docTypeChipColor(activeDoc.fileType)}>
                        {activeDoc.fileType}
                      </Chip>
                      <Chip
                        variant="caption"
                        color={activeDocIndexedCount === activeDocChunks.length ? 'lime' : 'yellow'}
                      >
                        {activeDocIndexedCount}/{activeDocChunks.length} vectors
                      </Chip>
                    </div>
                    <p className="mt-0.5 text-caption-1-regular text-text-secondary">
                      {activeDocFullText.length.toLocaleString()} characters ·{' '}
                      {activeDocFullText.split(/\s+/).filter(Boolean).length.toLocaleString()} words
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(activeDocFullText).then(() => {
                          setCopiedDocText(true);
                          window.setTimeout(() => setCopiedDocText(false), 1500);
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-primary-hover"
                    >
                      {copiedDocText ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copiedDocText ? 'Copied' : 'Copy Text'}
                    </button>

                    {onUseContextInChat && (
                      <button
                        type="button"
                        onClick={() =>
                          onUseContextInChat(
                            `[Source: ${activeDoc.title}]\n${activeDocFullText.slice(0, 4000)}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3 py-1.5 text-caption-1-semibold text-text-white shadow-nav-selected"
                      >
                        <Sparkles className="size-3.5" />
                        Ask AI (@{activeDoc.title.slice(0, 14)})
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <SegmentedControl
                    selectedKeys={[inspectorTab]}
                    onSelectionChange={(keys) => {
                      const next = Array.from(keys)[0] as 'text' | 'chunks' | undefined;
                      if (next) setInspectorTab(next);
                    }}
                    aria-label="Inspector view mode"
                  >
                    <SegmentedControlItem id="text">Extracted Text Preview</SegmentedControlItem>
                    <SegmentedControlItem id="chunks">
                      Chunks ({activeDocChunks.length})
                    </SegmentedControlItem>
                  </SegmentedControl>
                </div>

                {inspectorTab === 'text' ? (
                  <div
                    dir="auto"
                    className={cx(
                      'mt-3 max-h-[380px] flex-1 overflow-y-auto rounded-xl border border-separator-border bg-background-primary-default p-4 text-body-2-regular whitespace-pre-wrap break-words text-text-primary',
                      /[\u0600-\u06FF]/.test(activeDocFullText) ? 'font-urdu leading-[2.05]' : 'leading-relaxed'
                    )}
                  >
                    {activeDocFullText || 'No extracted text available.'}
                  </div>
                ) : (
                  <div className="mt-3 max-h-[380px] flex-1 space-y-2 overflow-y-auto pr-1">
                    {activeDocChunks.map((chunk) => {
                      const hasVec = Boolean(chunk.embedding && chunk.embedding.length > 0);
                      return (
                        <div
                          key={chunk.id ?? chunk.chunkIndex}
                          className="rounded-xl border border-separator-border bg-background-primary-default p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-caption-1-semibold text-text-primary">
                              Chunk #{chunk.chunkIndex + 1}
                            </span>
                            <Chip variant="caption" color={hasVec ? 'lime' : 'yellow'}>
                              {hasVec ? 'Indexed' : 'Not Indexed'}
                            </Chip>
                          </div>
                          <p
                            dir="auto"
                            className="mt-1.5 whitespace-pre-wrap text-body-2-regular text-text-secondary"
                          >
                            {chunk.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
