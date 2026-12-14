import { useState } from 'react';
import {
  RiArrowDownSLine,
  RiCpuLine,
  RiDatabase2Line,
  RiEyeOffLine,
  RiFlashlightLine,
  RiHardDrive2Line,
  RiPulseLine,
  RiSmartphoneLine,
} from '@remixicon/react';
import type { ActiveEngineBackend, DeviceCapabilities } from '@/services/ai/models';
import type { PwaStatus } from '@/services/pwa/installManager';
import { Chip } from '@/components/base/badges/chip';
import { cx } from '@/utils/cx';

export interface ResourceMonitorBarProps {
  capabilities: DeviceCapabilities | null;
  heapStats: { usedMB: number | null; limitMB: number | null };
  engineBadge: {
    ready: boolean;
    backend: ActiveEngineBackend | null;
    label: string;
    gpuInferenceActive?: boolean;
  };
  pwa: PwaStatus;
  onOpenTelemetryDrawer: () => void;
  onHideBar: () => void;
}

/**
 * Tiny toggleable & collapsible live Device Resource Monitor Taskbar.
 * Displays live browser JS heap RAM, CPU cores/threads, WebGPU status, viewport class,
 * and active AI engine footprint without taking vertical space away from chat.
 */
export function ResourceMonitorBar({
  capabilities,
  heapStats,
  engineBadge,
  pwa,
  onOpenTelemetryDrawer,
  onHideBar,
}: ResourceMonitorBarProps) {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('localmind_resbar_collapsed') !== 'false'
  );

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('localmind_resbar_collapsed', next ? 'true' : 'false');
      return next;
    });
  };

  const heapPct =
    heapStats.usedMB && heapStats.limitMB
      ? Math.min(100, Math.round((heapStats.usedMB / heapStats.limitMB) * 100))
      : null;

  return (
    <div
      role="region"
      aria-label="Live Device Resource Monitor"
      className="flex shrink-0 flex-col rounded-xl border border-border-button-default bg-background-primary-default px-2.5 py-1 text-caption-2-medium text-text-secondary shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Compact Always-Visible Strip */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1 font-semibold text-text-primary hover:text-accent-500"
            title={collapsed ? 'Expand system resource monitor' : 'Collapse system resource monitor'}
          >
            <RiPulseLine className="size-3.5 text-emerald-500" />
            <span>SysMon</span>
            <RiArrowDownSLine
              className={cx(
                'size-3.5 text-text-tertiary transition-transform duration-200',
                !collapsed && 'rotate-180'
              )}
            />
          </button>

          <span className="inline-flex items-center gap-1 tabular-nums" title="Tab JavaScript Heap / Device RAM">
            <RiDatabase2Line className="size-3 text-accent-500" />
            <span>
              RAM:{' '}
              <strong className="text-text-primary">
                {heapStats.usedMB !== null ? `${heapStats.usedMB} MB` : capabilities?.deviceMemoryGB ? `${capabilities.deviceMemoryGB} GB` : 'Active'}
              </strong>
              {heapPct !== null ? ` (${heapPct}%)` : ''}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 tabular-nums" title="CPU Cores & WebAssembly Threads">
            <RiCpuLine className="size-3 text-status-purple-text" />
            <span>
              CPU:{' '}
              <strong className="text-text-primary">
                {capabilities ? `${capabilities.cpuCores}c / ${capabilities.recommendedCpuThreads}T` : '...'}
              </strong>
            </span>
          </span>

          <span className="hidden items-center gap-1 sm:inline-flex">
            <RiFlashlightLine className="size-3 text-status-yellow-text" />
            <span>
              GPU:{' '}
              <strong className="text-text-primary">
                {engineBadge.gpuInferenceActive
                  ? capabilities?.shaderF16
                    ? 'GPU Inference FP16'
                    : 'GPU Inference'
                  : capabilities?.gpuReport.runtimeReady
                    ? capabilities.shaderF16
                      ? 'WebGPU Ready FP16'
                      : 'WebGPU Ready'
                    : capabilities?.gpuReport.detected
                      ? 'GPU Render · CPU Inference'
                      : 'CPU/Cloud'}
              </strong>
            </span>
          </span>

          <Chip variant="caption" color={engineBadge.ready ? 'lime' : 'soft'}>
            {engineBadge.ready ? `Active: ${engineBadge.label}` : 'Engine Idle'}
          </Chip>
        </div>

        {/* Toggle Actions */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenTelemetryDrawer}
            className="rounded-md px-1.5 py-0.5 text-caption-2-semibold text-accent-500 hover:bg-background-secondary-default"
          >
            Details
          </button>
          <button
            type="button"
            onClick={onHideBar}
            title="Hide Resource Monitor (re-enable in Settings)"
            aria-label="Hide Resource Monitor"
            className="rounded-md p-1 text-text-tertiary hover:bg-background-secondary-default hover:text-text-primary"
          >
            <RiEyeOffLine className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Second Row */}
      {!collapsed && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-separator-border pt-1 text-caption-2-regular text-text-secondary">
          <span className="inline-flex items-center gap-1">
            <RiHardDrive2Line className="size-3 text-text-tertiary" />
            Device RAM: <strong className="text-text-primary">{capabilities?.deviceMemoryGB ? `${capabilities.deviceMemoryGB} GB` : 'Private'}</strong>
          </span>
          <span>
            Isolation:{' '}
            <strong className={capabilities?.crossOriginIsolated ? 'text-status-lime-text' : 'text-status-yellow-text'}>
              {capabilities?.crossOriginIsolated ? 'COOP/COEP Multi-Thread ON' : 'Standard Single-Thread'}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <RiSmartphoneLine className="size-3 text-text-tertiary" />
            Screen: <strong className="text-text-primary capitalize">{pwa.viewportClass} ({pwa.platform})</strong>
          </span>
          <span>
            PWA SW:{' '}
            <strong className={pwa.swRegistered ? 'text-status-lime-text' : 'text-status-yellow-text'}>
              {pwa.swRegistered ? 'Active' : pwa.isSecureContext ? 'Pending' : 'Needs HTTPS'}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}
