import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import * as XLSX from 'xlsx';
import type { ParsedDocumentMeta, ParsedPageMeta } from '@/core/schemas';

// Bundle the pdf.js worker locally with Vite so PDFs work offline & under strict CSP/COEP
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedChunkInput {
  text: string;
  index: number;
}

export type OcrLanguagePreset = 'eng' | 'urd' | 'ara' | 'eng+urd' | 'eng+urd+ara';

export interface ParseFileOptions {
  ocrLang?: OcrLanguagePreset;
  onStatus?: (message: string) => void;
}

const ACCEPTED_TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'log',
  'html',
  'htm',
  'xml',
  'svg',
  'sql',
  'php',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'css',
  'yml',
  'yaml',
  'ini',
  'env',
  'conf',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tif', 'tiff']);
const WORD_EXTENSIONS = new Set(['docx']);
const EXCEL_EXTENSIONS = new Set(['xlsx', 'xls', 'ods']);

export const ALL_SUPPORTED_DOCUMENT_ACCEPT =
  '.txt,.md,.markdown,.csv,.tsv,.json,.jsonl,.log,.html,.htm,.xml,.sql,.php,.js,.jsx,.ts,.tsx,.py,.css,.yml,.yaml,.pdf,.docx,.xlsx,.xls,.ods,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff';

function getFileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSIONS.has(getFileExtension(file.name));
}

export function isSupportedDocumentFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (isImageFile(file)) return true;
  if (file.type === 'application/pdf' || ext === 'pdf') return true;
  if (WORD_EXTENSIONS.has(ext)) return true;
  if (EXCEL_EXTENSIONS.has(ext)) return true;
  if (file.type.startsWith('text/')) return true;
  if (
    file.type === 'application/json' ||
    file.type === 'application/xml' ||
    file.type === 'application/sql' ||
    file.type === 'application/javascript'
  ) {
    return true;
  }
  return ACCEPTED_TEXT_EXTENSIONS.has(ext);
}

async function createOcrWorker(
  ocrLang: OcrLanguagePreset,
  onStatus?: (message: string) => void
) {
  onStatus?.(`Initializing OCR (${ocrLang.toUpperCase()})...`);
  const { createWorker } = await import('tesseract.js');
  return createWorker(ocrLang, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onStatus?.(`OCR (${ocrLang}): ${Math.round(m.progress * 100)}%`);
      }
    },
  });
}

async function runTesseractOcr(
  input: Blob | HTMLCanvasElement,
  ocrLang: OcrLanguagePreset,
  onStatus?: (message: string) => void
): Promise<string> {
  const worker = await createOcrWorker(ocrLang, onStatus);
  try {
    const result = await worker.recognize(input);
    return (result.data.text ?? '').trim();
  } finally {
    await worker.terminate();
  }
}

async function extractPdfTextWithOcrFallback(
  file: File,
  options?: ParseFileOptions
): Promise<{ text: string; pageCount: number; ocrUsed: boolean; pages: ParsedPageMeta[] }> {
  const ocrLang = options?.ocrLang ?? 'eng+urd';
  options?.onStatus?.(`Reading PDF pages from "${file.name}"...`);

  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pageTexts: string[] = [];
  const pages: ParsedPageMeta[] = [];
  let ocrUsed = false;
  let sharedOcrWorker: Awaited<ReturnType<typeof createOcrWorker>> | null = null;

  try {
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const nativeText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (nativeText.length >= 25) {
        pageTexts.push(`[Page ${p}]\n${nativeText}`);
        pages.push({ page: p, charCount: nativeText.length, ocrUsed: false });
        continue;
      }

      // Scanned/image-only PDF page -> render onto canvas and reuse ONE Tesseract worker across all pages
      options?.onStatus?.(`Scanned PDF page ${p}/${pdf.numPages} — running OCR...`);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        if (!sharedOcrWorker) {
          sharedOcrWorker = await createOcrWorker(ocrLang, options?.onStatus);
        }
        const ocrRes = await sharedOcrWorker.recognize(canvas);
        const ocrText = (ocrRes.data.text ?? '').trim();
        if (ocrText) {
          ocrUsed = true;
          pageTexts.push(`[Page ${p} OCR]\n${ocrText}`);
          pages.push({ page: p, charCount: ocrText.length, ocrUsed: true });
        }
      }
    }
  } finally {
    if (sharedOcrWorker) {
      await sharedOcrWorker.terminate().catch(() => {});
    }
  }

  const combined = pageTexts.join('\n\n').trim();
  if (!combined) {
    throw new Error(`No readable text or scanned characters found inside "${file.name}".`);
  }
  return { text: combined, pageCount: pdf.numPages, ocrUsed, pages };
}

async function extractSpreadsheetText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array' });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet).trim();
    if (csv) {
      parts.push(`[Sheet: ${sheetName}]\n${csv}`);
    }
  }
  return parts.join('\n\n').trim();
}

export async function readUploadedFileDetailed(
  file: File,
  options?: ParseFileOptions
): Promise<{ text: string; meta: ParsedDocumentMeta }> {
  const t0 = performance.now();
  if (!isSupportedDocumentFile(file)) {
    throw new Error(
      `Unsupported file "${file.name}". Supported: PDF, Word (.docx), Excel (.xlsx/.xls), Images (PNG/JPG/WebP/TIFF OCR), CSV, JSON, Markdown, and text/code.`
    );
  }

  const ext = getFileExtension(file.name);
  const ocrLang = options?.ocrLang ?? 'eng+urd';
  let text = '';
  let pageCount = 1;
  let ocrUsed = false;
  let pages: ParsedPageMeta[] | undefined;

  if (isImageFile(file)) {
    text = await runTesseractOcr(file, ocrLang, options?.onStatus);
    if (!text) {
      throw new Error(`OCR did not detect readable text inside "${file.name}".`);
    }
    ocrUsed = true;
    pages = [{ page: 1, charCount: text.length, ocrUsed: true }];
  } else if (ext === 'pdf' || file.type === 'application/pdf') {
    const pdfRes = await extractPdfTextWithOcrFallback(file, options);
    text = pdfRes.text;
    pageCount = pdfRes.pageCount;
    ocrUsed = pdfRes.ocrUsed;
    pages = pdfRes.pages;
  } else if (WORD_EXTENSIONS.has(ext)) {
    options?.onStatus?.(`Extracting text from Word document "${file.name}"...`);
    const buf = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buf });
    text = (res.value ?? '').trim();
  } else if (EXCEL_EXTENSIONS.has(ext)) {
    options?.onStatus?.(`Parsing Excel workbook "${file.name}"...`);
    text = await extractSpreadsheetText(file);
  } else {
    const raw = await file.text();
    if (ext === 'html' || ext === 'htm') {
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      text = (doc.body?.textContent ?? raw).replace(/\s+\n/g, '\n').trim();
    } else {
      text = raw.trim();
    }
  }

  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return {
    text,
    meta: {
      fileName: file.name,
      ext: ext.toUpperCase() || 'TEXT',
      sizeBytes: file.size,
      pageCount,
      wordCount,
      ocrUsed,
      ocrLang: ocrUsed ? ocrLang : undefined,
      durationMs: Math.round(performance.now() - t0),
      pages,
    },
  };
}

/**
 * Universal client-side document & OCR extractor. Supports plain text, code,
 * HTML, CSV, JSON, PDFs (both selectable text & scanned pages), Word (.docx),
 * Excel (.xlsx/.xls), and Images/Camera snapshots (English + Urdu/Arabic OCR).
 */
export async function readUploadedFileAsText(
  file: File,
  options?: ParseFileOptions
): Promise<string> {
  const res = await readUploadedFileDetailed(file, options);
  return res.text;
}

export function chunkText(text: string, maxChars = 650, overlap = 90): ParsedChunkInput[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) {
    return [{ index: 0, text: cleaned }];
  }

  const chunks: ParsedChunkInput[] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + maxChars, cleaned.length);
    if (end < cleaned.length) {
      const lastBreak = Math.max(
        cleaned.lastIndexOf('\n', end),
        cleaned.lastIndexOf('. ', end),
        cleaned.lastIndexOf(' ', end)
      );
      if (lastBreak > start + Math.floor(maxChars * 0.45)) {
        end = lastBreak + 1;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice) {
      chunks.push({ index, text: slice });
      index += 1;
    }
    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface ImportedProductRow {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
}

export function parseProductsFromFileText(
  filename: string,
  text: string
): ImportedProductRow[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const isJson =
    filename.toLowerCase().endsWith('.json') ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('{');
  if (isJson) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { products?: unknown[] }).products)
        ? (parsed as { products: unknown[] }).products
        : [];

    return arr
      .filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null)
      .map((r, idx) => ({
        sku: String(r.sku ?? `IMP-${Date.now().toString().slice(-4)}-${idx + 1}`),
        name: String(r.name ?? '').trim(),
        category: String(r.category ?? 'Imported').trim() || 'Imported',
        price: Number(r.price) || 0,
        stock: Number.parseInt(String(r.stock ?? '0'), 10) || 0,
        description: String(r.description ?? r.name ?? '').trim(),
      }))
      .filter((r) => r.name.length > 0);
  }

  const lines = trimmed
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0 && !l.trim().startsWith('[Sheet:'));
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const skuIdx = col(['sku', 'code', 'id']);
  const nameIdx = col(['name', 'title', 'product', 'item']);
  const catIdx = col(['category', 'group', 'type']);
  const priceIdx = col(['price', 'cost', 'amount']);
  const stockIdx = col(['stock', 'qty', 'quantity']);
  const descIdx = col(['description', 'desc', 'details', 'notes']);

  const rows: ImportedProductRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const name = (nameIdx >= 0 ? cells[nameIdx] : cells[0])?.trim() ?? '';
    if (!name) continue;
    const desc = (descIdx >= 0 ? cells[descIdx] : name)?.trim() || name;
    rows.push({
      sku:
        (skuIdx >= 0 ? cells[skuIdx] : '')?.trim() ||
        `ROW-${i}-${Date.now().toString().slice(-3)}`,
      name,
      category: (catIdx >= 0 ? cells[catIdx] : '')?.trim() || 'Imported',
      price: Number.parseFloat(priceIdx >= 0 ? cells[priceIdx] : '0') || 0,
      stock: Number.parseInt(stockIdx >= 0 ? cells[stockIdx] : '0', 10) || 0,
      description: desc,
    });
  }
  return rows;
}
