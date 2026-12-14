import { useState } from 'react';
import {
  RiCpuLine,
  RiFlashlightLine,
  RiHardDrive2Line,
  RiRefreshLine,
  RiShieldCheckLine,
  RiSmartphoneLine,
} from '@remixicon/react';
import type { DeviceCapabilities } from '@/services/ai/models';
import { cx } from '@/utils/cx';

interface DeviceDiagnosticsProps {
  capabilities: DeviceCapabilities | null;
  heapStats: { usedMB: number | null; limitMB: number | null };
  onRefresh: () => void;
}

export default function DeviceDiagnostics({
  capabilities,
  heapStats,
  onRefresh,
}: DeviceDiagnosticsProps) {
  const [showTestingGuide, setShowTestingGuide] = useState(true);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 sm:gap-5">
      <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-accent-500/10 text-accent-500">
              <RiCpuLine className="size-5" />
            </span>
            <div>
              <h2 className="text-title-2-semibold text-text-primary">
                Hardware &amp; Low-End Performance Lab
              </h2>
              <p className="mt-0.5 text-body-regular text-text-secondary">
                Live browser capability detection for WebGPU acceleration, memory budget, and offline storage.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTestingGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-body-2-medium text-text-primary hover:bg-background-secondary-hover"
            >
              <RiSmartphoneLine className="size-4" />
              {showTestingGuide ? 'Hide Simulator Guide' : 'Show Simulator Guide'}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-3.5 py-1.5 text-body-2-semibold text-text-white shadow-nav-selected hover:brightness-[1.06]"
            >
              <RiRefreshLine className="size-4" />
              Refresh Scan
            </button>
          </div>
        </div>

        {capabilities ? (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <div className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                <RiFlashlightLine className="size-4" />
                Graphics Acceleration
              </div>
              <div
                className={cx(
                  'mt-1.5 text-headline-semibold',
                  capabilities.gpuReport.runtimeReady ? 'text-emerald-500' : 'text-amber-500'
                )}
              >
                {capabilities.gpuReport.runtimeReady
                  ? capabilities.shaderF16
                    ? 'WebGPU Ready (FP16)'
                    : 'WebGPU Ready (F32)'
                  : capabilities.gpuReport.detected
                    ? 'GPU Rendering · CPU Inference'
                    : 'CPU Mode (WASM)'}
              </div>
              <p className="mt-1 text-caption-1-regular text-text-secondary" title={capabilities.gpuReport.detail}>
                {capabilities.gpuReport.detail}
              </p>
              <ul className="mt-2 space-y-1 text-caption-2-regular text-text-secondary">
                <li>
                  GPU detected:{' '}
                  <strong className="text-text-primary">
                    {capabilities.gpuReport.detected ? (capabilities.gpuReport.renderer ?? 'Yes') : 'No'}
                  </strong>
                </li>
                <li>
                  WebGPU API:{' '}
                  <strong className="text-text-primary">{capabilities.gpuReport.webgpuApi ? 'Present' : 'Absent'}</strong>
                  {' · Adapter: '}
                  <strong className="text-text-primary">
                    {capabilities.gpuReport.adapter
                      ? (capabilities.gpuReport.adapterName ?? 'Yes')
                      : 'None returned'}
                  </strong>
                </li>
                <li>
                  Device init:{' '}
                  <strong className="text-text-primary">{capabilities.gpuReport.device ? 'OK' : '—'}</strong>
                  {' · WebLLM-ready: '}
                  <strong className="text-text-primary">
                    {capabilities.gpuReport.runtimeReady ? 'Yes' : 'No — CPU fallback'}
                  </strong>
                </li>
                <li>
                  GPU inference now:{' '}
                  <strong className="text-text-primary">
                    {capabilities.gpuReport.inferenceGpu ? 'Active (WebLLM loaded)' : 'Inactive (no GPU model loaded)'}
                  </strong>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <div className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                <RiCpuLine className="size-4" />
                Memory &amp; CPU Cores
              </div>
              <div className="mt-1.5 text-headline-semibold text-text-primary">
                {capabilities.deviceMemoryGB !== null ? `${capabilities.deviceMemoryGB} GB RAM` : 'RAM Private'} ·{' '}
                {capabilities.cpuCores} cores
              </div>
              <p className="mt-1 text-caption-1-regular text-text-secondary">
                {heapStats.usedMB !== null
                  ? `Tab JS Heap: ${heapStats.usedMB} MB / ${heapStats.limitMB} MB`
                  : 'Live JS Heap metric shown in Chromium browsers'}
              </p>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <div className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                <RiHardDrive2Line className="size-4" />
                Offline Model Cache
              </div>
              <div
                className={cx(
                  'mt-1.5 text-headline-semibold',
                  capabilities.cacheApiAvailable ? 'text-emerald-500' : 'text-amber-500'
                )}
              >
                {capabilities.cacheApiAvailable ? 'Cache API Ready' : 'Cache Unavailable'}
              </div>
              <p className="mt-1 text-caption-1-regular text-text-secondary">
                {capabilities.maxBufferMB !== null
                  ? `Max GPU Buffer: ${capabilities.maxBufferMB} MB`
                  : 'IndexedDB + CacheStorage persistent'}
              </p>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <div className="flex items-center gap-1.5 text-caption-1-medium text-text-tertiary">
                <RiShieldCheckLine className="size-4" />
                Recommended Profile
              </div>
              <div className="mt-1.5 text-headline-semibold text-text-primary">
                {capabilities.recommendedModel === 'smollm2-135m'
                  ? 'Fast & Light (135M)'
                  : 'Balanced (360M)'}
              </div>
              <p className="mt-1 text-caption-1-regular text-text-secondary">
                {capabilities.recommendedEngine === 'webgpu-webllm'
                  ? 'Hybrid: WebLLM WebGPU Worker'
                  : 'Hybrid: WASM CPU / GGUF Worker'}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-body-regular text-text-secondary">Scanning hardware capabilities...</p>
        )}

        {showTestingGuide && (
          <div className="mt-5 rounded-2xl border border-accent-500/25 bg-accent-500/5 p-4">
            <strong className="text-body-semibold text-text-primary">
              Simulate a $100 Android Phone in Chrome / Edge DevTools:
            </strong>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-body-2-regular text-text-secondary">
              <li>
                <strong>CPU Throttling:</strong> Press <code className="font-mono text-text-primary">F12</code> →{' '}
                <em>Performance</em> → set CPU to <strong>4x or 6x slowdown</strong> to verify Web Workers keep the UI silky smooth.
              </li>
              <li>
                <strong>Slow 3G Network:</strong> In <em>Network</em>, test <strong>Slow 3G</strong> + lazy loading and Cache API persistence.
              </li>
              <li>
                <strong>Mobile Viewport:</strong> Press <code className="font-mono text-text-primary">Ctrl+Shift+M</code> and pick <em>Moto G4</em> or <em>Galaxy Fold</em>.
              </li>
              <li>
                <strong>Memory Check:</strong> Watch Windows Task Manager (<code className="font-mono text-text-primary">Ctrl+Shift+Esc</code>) → <em>Commit Size</em> (~100–150 MB delta for the 23 MB INT8 embedding model).
              </li>
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
