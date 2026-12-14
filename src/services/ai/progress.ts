export interface ProgressSnapshot {
  percent: number;
  remainingPercent: number;
  loadedMB?: number;
  totalMB?: number;
  remainingMB?: number;
  speedMBps?: number;
  etaSeconds?: number;
  completedItems?: number;
  totalItems?: number;
  remainingItems?: number;
  phaseLabel: string;
}

export function formatEta(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s left`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}m ${secs}s left`;
}

export function formatProgressDetails(p: ProgressSnapshot | null): string {
  if (!p) return '';
  const parts: string[] = [];

  if (typeof p.totalItems === 'number' && typeof p.completedItems === 'number') {
    parts.push(`${p.completedItems}/${p.totalItems} done`);
    if (typeof p.remainingItems === 'number' && p.remainingItems > 0) {
      parts.push(`${p.remainingItems} remaining`);
    }
  } else if (typeof p.totalMB === 'number' && p.totalMB > 0 && typeof p.loadedMB === 'number') {
    parts.push(`${p.loadedMB.toFixed(1)} / ${p.totalMB.toFixed(1)} MB`);
    if (typeof p.remainingMB === 'number' && p.remainingMB > 0.05) {
      parts.push(`${p.remainingMB.toFixed(1)} MB remaining`);
    }
  }

  if (typeof p.speedMBps === 'number' && p.speedMBps > 0.05) {
    parts.push(`${p.speedMBps.toFixed(1)} MB/s`);
  }

  const etaText = formatEta(p.etaSeconds);
  if (etaText) {
    parts.push(etaText);
  }

  return parts.join(' · ');
}

export function fromWebLLMReport(report: {
  progress: number;
  timeElapsed: number;
  text: string;
}): ProgressSnapshot {
  const clamped = Math.min(Math.max(report.progress || 0, 0), 1);
  const percent = Math.round(clamped * 100);
  const remainingPercent = Math.max(0, 100 - percent);

  let etaSeconds: number | undefined;
  if (clamped >= 0.03 && clamped < 0.995 && report.timeElapsed > 0.5) {
    etaSeconds = Math.max(0, report.timeElapsed / clamped - report.timeElapsed);
  }

  return {
    percent,
    remainingPercent,
    etaSeconds,
    phaseLabel: report.text || 'Preparing WebGPU model...',
  };
}

export interface TransformersProgressInfo {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

export function createTransformersProgressTracker() {
  const fileBytes = new Map<string, { loaded: number; total: number }>();
  let downloadStartedAt: number | null = null;
  let hasLargeWeightFile = false;
  let highWaterPercent = 0;

  return function update(info: TransformersProgressInfo): ProgressSnapshot | null {
    const file = info.file ?? 'model';
    const isLarge =
      (typeof info.total === 'number' && info.total >= 500_000) || file.endsWith('.onnx');

    if (typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0) {
      if (isLarge && !hasLargeWeightFile) {
        hasLargeWeightFile = true;
        // Reset water mark when switching from small tokenizer JSONs to actual ONNX weights
        highWaterPercent = 0;
        downloadStartedAt = performance.now();
      }
      if (!downloadStartedAt) {
        downloadStartedAt = performance.now();
      }

      fileBytes.set(file, {
        loaded: Math.min(info.loaded, info.total),
        total: info.total,
      });

      let loadedSum = 0;
      let totalSum = 0;
      for (const [fname, entry] of fileBytes.entries()) {
        const entryIsLarge = entry.total >= 500_000 || fname.endsWith('.onnx');
        if (hasLargeWeightFile && !entryIsLarge) continue;
        loadedSum += entry.loaded;
        totalSum += entry.total;
      }

      if (totalSum <= 0) return null;

      const rawPct = Math.round((loadedSum / totalSum) * 100);
      const percent = Math.min(100, Math.max(highWaterPercent, rawPct));
      highWaterPercent = percent;

      const loadedMB = loadedSum / (1024 * 1024);
      const totalMB = totalSum / (1024 * 1024);
      const remainingMB = Math.max(0, totalMB - loadedMB);

      const elapsedSec = downloadStartedAt
        ? Math.max((performance.now() - downloadStartedAt) / 1000, 0.1)
        : 0.1;
      const bytesPerSec = loadedSum / elapsedSec;
      const speedMBps = bytesPerSec / (1024 * 1024);
      const etaSeconds =
        bytesPerSec > 1024 && loadedSum < totalSum
          ? (totalSum - loadedSum) / bytesPerSec
          : undefined;

      const shortFile = file.split('/').pop() || file;
      return {
        percent,
        remainingPercent: Math.max(0, 100 - percent),
        loadedMB,
        totalMB,
        remainingMB,
        speedMBps,
        etaSeconds,
        phaseLabel: hasLargeWeightFile
          ? `Downloading ${shortFile}`
          : `Loading metadata (${shortFile})`,
      };
    }

    if (typeof info.progress === 'number') {
      const pct = Math.min(100, Math.max(0, Math.round(info.progress)));
      return {
        percent: pct,
        remainingPercent: Math.max(0, 100 - pct),
        phaseLabel: `${info.status ?? 'Loading'} ${file.split('/').pop() || ''}`.trim(),
      };
    }

    return null;
  };
}
