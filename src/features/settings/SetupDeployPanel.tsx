import { useCallback, useEffect, useState } from 'react';
import {
  RiCheckLine,
  RiCloseCircleLine,
  RiCloudLine,
  RiCodeSSlashLine,
  RiDatabase2Line,
  RiDownload2Line,
  RiFileCopyLine,
  RiHardDrive2Line,
  RiRefreshLine,
  RiServerLine,
  RiShieldCheckLine,
} from '@remixicon/react';
import { DEFAULT_PHP_API_URL, DEFAULT_PHP_SETUP_URL } from '@/services/db/database';
import type { DeviceCapabilities } from '@/services/ai/models';
import { cx } from '@/utils/cx';

type DeployTarget = 'offline' | 'php-mariadb' | 'cloud-static';

interface SetupWizardProps {
  capabilities: DeviceCapabilities | null;
  onSyncMariaDB?: () => void;
}

interface PhpEnvProbe {
  reachable: boolean;
  phpVersion?: string;
  pdoMysqlOk?: boolean;
  writableOk?: boolean;
  configExists?: boolean;
  locked?: boolean;
  message?: string;
}

const HEADERS_TEMPLATE = `/*.wasm
  Content-Type: application/wasm
  Cache-Control: public, max-age=2592000

/assets/*
  Cache-Control: public, max-age=2592000, immutable
`;

const REDIRECTS_TEMPLATE = `/*  /index.html  200
`;

const VERCEL_JSON_TEMPLATE = `{
  "headers": [
    {
      "source": "/assets/(.*)\\\\.wasm",
      "headers": [
        { "key": "Content-Type", "value": "application/wasm" },
        { "key": "Cache-Control", "value": "public, max-age=2592000, immutable" }
      ]
    }
  ]
}
`;

const SETUP_TARGET_KEY = 'browser_ai_setup_target';
const SETUP_URL_KEY = 'browser_ai_php_setup_url';
const API_URL_KEY = 'browser_ai_php_api_url';
const DB_FORM_KEY = 'browser_ai_db_form';
const DB_PASS_SESSION_KEY = 'browser_ai_db_pass';

function loadSavedDbForm() {
  const defaultOrigin = typeof window !== 'undefined' ? window.location.origin : '*';
  let parsed: Partial<{
    db_host: string;
    db_port: string;
    db_name: string;
    db_user: string;
    cors_origin: string;
    seed_demo: boolean;
  }> = {};
  try {
    const raw = localStorage.getItem(DB_FORM_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    // Ignore invalid JSON
  }
  let sessionPass = '';
  try {
    sessionPass = sessionStorage.getItem(DB_PASS_SESSION_KEY) ?? '';
  } catch {
    sessionPass = '';
  }
  return {
    db_host: parsed.db_host ?? 'localhost',
    db_port: parsed.db_port ?? '3306',
    db_name: parsed.db_name ?? '',
    db_user: parsed.db_user ?? '',
    db_pass: sessionPass,
    cors_origin: parsed.cors_origin ?? defaultOrigin,
    seed_demo: typeof parsed.seed_demo === 'boolean' ? parsed.seed_demo : true,
  };
}

export default function SetupWizard({ capabilities, onSyncMariaDB }: SetupWizardProps) {
  const [target, setTarget] = useState<DeployTarget>(() => {
    const savedTarget = localStorage.getItem(SETUP_TARGET_KEY);
    if (savedTarget === 'offline' || savedTarget === 'php-mariadb' || savedTarget === 'cloud-static') {
      return savedTarget;
    }
    const saved = localStorage.getItem('browser_ai_catalog_source');
    return saved === 'mariadb' ? 'php-mariadb' : 'offline';
  });

  const [setupUrl, setSetupUrl] = useState(
    () => localStorage.getItem(SETUP_URL_KEY) || DEFAULT_PHP_SETUP_URL
  );
  const [apiUrl, setApiUrl] = useState(
    () => localStorage.getItem(API_URL_KEY) || DEFAULT_PHP_API_URL
  );

  const [dbForm, setDbForm] = useState(loadSavedDbForm);

  useEffect(() => {
    localStorage.setItem(SETUP_TARGET_KEY, target);
  }, [target]);

  useEffect(() => {
    localStorage.setItem(SETUP_URL_KEY, setupUrl);
  }, [setupUrl]);

  useEffect(() => {
    localStorage.setItem(API_URL_KEY, apiUrl);
  }, [apiUrl]);

  useEffect(() => {
    const { db_pass, ...persistable } = dbForm;
    try {
      localStorage.setItem(DB_FORM_KEY, JSON.stringify(persistable));
      sessionStorage.setItem(DB_PASS_SESSION_KEY, db_pass);
    } catch {
      // Ignore storage quota errors
    }
  }, [dbForm]);

  const [phpProbe, setPhpProbe] = useState<PhpEnvProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [wizardFeedback, setWizardFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const probeServer = useCallback(async () => {
    setProbing(true);
    try {
      const res = await fetch(`${setupUrl}?format=json`, {
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setPhpProbe({
          reachable: false,
          message:
            'PHP server not detected at this URL (normal when running locally with Vite or on Netlify/Vercel).',
        });
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        status?: {
          phpVersion?: string;
          pdoMysqlOk?: boolean;
          writableOk?: boolean;
          configExists?: boolean;
          locked?: boolean;
        };
      };
      if (data.ok && data.status) {
        setPhpProbe({
          reachable: true,
          ...data.status,
          message: data.status.configExists
            ? 'PHP server & MariaDB config.php detected.'
            : 'PHP server detected! Ready to configure MariaDB (optional).',
        });
      } else {
        setPhpProbe({ reachable: false, message: 'Unexpected setup.php response.' });
      }
    } catch {
      setPhpProbe({
        reachable: false,
        message: 'Running in pure browser/static mode (no PHP server reached).',
      });
    } finally {
      setProbing(false);
    }
  }, [setupUrl]);

  useEffect(() => {
    void probeServer();
  }, [probeServer]);

  const runPhpSetupAction = async (action: 'test' | 'install' | 'skip_db') => {
    setActionBusy(true);
    setWizardFeedback(null);
    try {
      const res = await fetch(`${setupUrl}?format=json`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          action,
          ...dbForm,
          db_port: Number.parseInt(dbForm.db_port, 10) || 3306,
        }),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setWizardFeedback({
          ok: false,
          text: 'PHP endpoint is not executing here (you are probably on localhost Vite or static cloud hosting). Upload deploy/1-php-mariadb-hosting/ to your PHP host first, or download config.php below.',
        });
        return;
      }
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (data.ok) {
        if (action === 'install') {
          localStorage.setItem('browser_ai_catalog_source', 'mariadb');
          localStorage.setItem('browser_ai_php_api_url', apiUrl);
        } else if (action === 'skip_db') {
          localStorage.setItem('browser_ai_catalog_source', 'local');
        }
        setWizardFeedback({ ok: true, text: data.message ?? 'Success!' });
        await probeServer();
      } else {
        setWizardFeedback({ ok: false, text: data.error ?? 'Setup action failed.' });
      }
    } catch (err) {
      setWizardFeedback({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const buildGeneratedConfigPhp = () => {
    const safe = (v: string) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `<?php
return [
    'db_host' => '${safe(dbForm.db_host)}',
    'db_port' => ${Number.parseInt(dbForm.db_port, 10) || 3306},
    'db_name' => '${safe(dbForm.db_name || 'your_erp_database')}',
    'db_user' => '${safe(dbForm.db_user || 'your_db_username')}',
    'db_pass' => '${safe(dbForm.db_pass)}',
    'charset' => 'utf8mb4',
    'cors_origin' => '${safe(dbForm.cors_origin || '*')}',
];
`;
  };

  const isHttpsOrLocal =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 sm:gap-5">
      {/* Header + Environment Readiness */}
      <section className="rounded-2xl border border-border-button-default bg-background-primary-default p-4 shadow-card sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-3 py-1 text-caption-1-semibold text-accent-500">
              <RiShieldCheckLine className="size-3.5" />
              Optional &amp; Hybrid Architecture
            </span>
            <h2 className="mt-2 text-title-1-semibold text-text-primary">
              Installation, Database &amp; Cloud Deploy Wizard
            </h2>
            <p className="mt-1 text-body-regular text-text-secondary">
              Run 100% offline in the browser, deploy free to Netlify/Vercel/GitHub Pages, or connect your shared PHP + MariaDB hosting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void probeServer()}
            disabled={probing}
            className="inline-flex items-center gap-2 rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 py-2 text-body-2-medium text-text-primary transition-colors duration-150 hover:bg-background-secondary-hover"
          >
            <RiRefreshLine className={cx('size-4', probing && 'animate-spin')} />
            Re-check Environment
          </button>
        </div>

        {/* Live Readiness Checks */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
            <span className="text-caption-1-medium text-text-tertiary">Secure Origin</span>
            <div className="mt-1 flex items-center gap-2 text-body-medium">
              {isHttpsOrLocal ? (
                <RiCheckLine className="size-4 text-emerald-500" />
              ) : (
                <RiCloseCircleLine className="size-4 text-amber-500" />
              )}
              <span>{isHttpsOrLocal ? 'HTTPS / Localhost OK' : 'Needs HTTPS for WebGPU'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
            <span className="text-caption-1-medium text-text-tertiary">Browser AI Runtime</span>
            <div className="mt-1 flex items-center gap-2 text-body-medium">
              <RiCheckLine className="size-4 text-emerald-500" />
              <span>{capabilities?.webgpuAvailable ? 'WebGPU + WASM Ready' : 'WASM + GGUF Ready'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
            <span className="text-caption-1-medium text-text-tertiary">Offline Cache &amp; DB</span>
            <div className="mt-1 flex items-center gap-2 text-body-medium">
              <RiCheckLine className="size-4 text-emerald-500" />
              <span>IndexedDB + Cache API</span>
            </div>
          </div>

          <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-3.5">
            <span className="text-caption-1-medium text-text-tertiary">PHP + MariaDB Server</span>
            <div className="mt-1 flex items-center gap-2 text-body-medium">
              {phpProbe?.reachable ? (
                <RiCheckLine className="size-4 text-emerald-500" />
              ) : (
                <RiServerLine className="size-4 text-text-tertiary" />
              )}
              <span>{phpProbe?.reachable ? `PHP ${phpProbe.phpVersion}` : 'Optional (Not Detected)'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Deployment / Mode Picker */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(
          [
            {
              id: 'offline' as const,
              icon: RiHardDrive2Line,
              title: '100% Browser Offline',
              badge: 'Zero Setup',
              desc: 'Use right away with IndexedDB, Cache API, preset models, or local .gguf files. No server needed.',
            },
            {
              id: 'php-mariadb' as const,
              icon: RiDatabase2Line,
              title: 'Shared PHP + MariaDB',
              badge: 'Hybrid ERP',
              desc: 'Configure MariaDB automatically via setup.php and upload deploy/1-php-mariadb-hosting/ to public_html/.',
            },
            {
              id: 'cloud-static' as const,
              icon: RiCloudLine,
              title: 'Netlify / Vercel / GitHub',
              badge: 'Free Cloud',
              desc: 'Upload deploy/2-netlify-vercel-github/ with pre-built _headers, _redirects, and vercel.json.',
            },
          ] as const
        ).map((card) => {
          const Icon = card.icon;
          const active = target === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setTarget(card.id)}
              className={cx(
                'flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all duration-150',
                active
                  ? 'border-accent-500 bg-accent-500/10 shadow-sm'
                  : 'border-border-button-default bg-background-primary-default hover:bg-background-primary-hover'
              )}
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-background-secondary-default text-accent-500">
                  <Icon className="size-5" />
                </span>
                <span className="rounded-full bg-background-secondary-default px-2.5 py-0.5 text-caption-2-semibold text-text-secondary">
                  {card.badge}
                </span>
              </div>
              <strong className="text-headline-medium text-text-primary">{card.title}</strong>
              <p className="text-body-2-regular text-text-secondary">{card.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Panel 1: Browser Offline */}
      {target === 'offline' && (
        <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
          <h3 className="text-title-3-semibold text-text-primary">
            Browser-Only Mode (No Database or Cloud Account Required)
          </h3>
          <p className="mt-1 text-body-regular text-text-secondary">
            Everything is already active. Your chat threads, semantic search vectors, and downloaded AI models stay private on this device.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('browser_ai_catalog_source', 'local');
                setWizardFeedback({
                  ok: true,
                  text: 'Browser-Only Offline Mode saved as your active catalog source.',
                });
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-body-2-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06]"
            >
              <RiCheckLine className="size-4" />
              Use Browser-Only Offline Mode
            </button>
          </div>
        </section>
      )}

      {/* Panel 2: Shared PHP + MariaDB Wizard */}
      {target === 'php-mariadb' && (
        <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-title-3-semibold text-text-primary">
                PHP + MariaDB Interactive Database Setup
              </h3>
              <p className="mt-1 text-body-regular text-text-secondary">
                Ready-to-upload folder on your PC: <code className="font-mono text-accent-500">deploy/1-php-mariadb-hosting/</code>
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadFile('config.php', buildGeneratedConfigPhp())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-1.5 text-caption-1-semibold text-text-primary hover:bg-background-secondary-hover"
            >
              <RiDownload2Line className="size-4" />
              Download config.php
            </button>
          </div>

          {phpProbe && (
            <div
              className={cx(
                'mt-4 rounded-2xl border p-3.5 text-body-2-medium',
                phpProbe.reachable
                  ? 'status-surface-ok'
                  : 'border-separator-border bg-background-secondary-default text-text-secondary'
              )}
            >
              <strong>Status:</strong> {phpProbe.message}{' '}
              {phpProbe.reachable && (
                <span>
                  (PDO MySQL: {phpProbe.pdoMysqlOk ? 'OK' : 'Missing'} · Writable:{' '}
                  {phpProbe.writableOk ? 'Yes' : 'No'} · Locked: {phpProbe.locked ? 'Yes' : 'No'})
                </span>
              )}
            </div>
          )}

          {wizardFeedback && (
            <div
              className={cx(
                'mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 text-body-2-medium',
                wizardFeedback.ok ? 'status-surface-ok' : 'status-surface-err'
              )}
            >
              <span>{wizardFeedback.text}</span>
              {wizardFeedback.ok && onSyncMariaDB && (
                <button
                  type="button"
                  onClick={onSyncMariaDB}
                  className="rounded-xl border border-current/25 px-3 py-1.5 text-caption-1-semibold hover:opacity-85"
                >
                  Open Smart Search →
                </button>
              )}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              PHP Setup Endpoint URL
              <input
                value={setupUrl}
                onChange={(e) => setSetupUrl(e.target.value)}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              PHP Products API URL
              <input
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              MariaDB Host
              <input
                value={dbForm.db_host}
                onChange={(e) => setDbForm((s) => ({ ...s, db_host: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Port
              <input
                type="number"
                value={dbForm.db_port}
                onChange={(e) => setDbForm((s) => ({ ...s, db_port: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Database Name
              <input
                value={dbForm.db_name}
                placeholder="e.g. myuser_erp"
                onChange={(e) => setDbForm((s) => ({ ...s, db_name: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Database Username
              <input
                value={dbForm.db_user}
                placeholder="e.g. myuser_ai"
                onChange={(e) => setDbForm((s) => ({ ...s, db_user: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Database Password
              <input
                type="password"
                value={dbForm.db_pass}
                placeholder="MariaDB password"
                onChange={(e) => setDbForm((s) => ({ ...s, db_pass: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-caption-1-medium text-text-secondary">
              Allowed Origin (CORS)
              <input
                value={dbForm.cors_origin}
                onChange={(e) => setDbForm((s) => ({ ...s, cors_origin: e.target.value }))}
                className="rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2 text-body-2-regular text-text-primary outline-none focus:ring-2 focus:ring-border-focus-ring"
              />
            </label>
          </div>

          <label className="mt-3 inline-flex items-center gap-2 text-body-2-regular text-text-secondary">
            <input
              type="checkbox"
              checked={dbForm.seed_demo}
              onChange={(e) => setDbForm((s) => ({ ...s, seed_demo: e.target.checked }))}
              className="size-4 accent-accent-500"
            />
            Seed 6 sample ERP products into MariaDB during setup
          </label>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void runPhpSetupAction('test')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-2 text-body-2-semibold text-text-primary hover:bg-background-secondary-hover disabled:opacity-50"
            >
              Test Connection
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void runPhpSetupAction('install')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-accent-500 to-accent-600 px-4 py-2 text-body-2-semibold text-text-white shadow-nav-selected transition hover:brightness-[1.06] disabled:opacity-50"
            >
              <RiDatabase2Line className="size-4" />
              Install Database &amp; Create config.php
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void runPhpSetupAction('skip_db')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-4 py-2 text-body-2-medium text-text-secondary hover:bg-background-primary-hover"
            >
              Skip Database (Use Offline IndexedDB)
            </button>
          </div>

          <div className="mt-5 rounded-2xl border border-separator-border bg-background-secondary-default p-4 text-body-2-regular text-text-secondary">
            <strong className="text-text-primary">Quick Shared Hosting Steps:</strong>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Run <code className="font-mono text-text-primary">pnpm run build</code> on your PC.
              </li>
              <li>
                Upload everything inside{' '}
                <code className="font-mono text-text-primary">deploy/1-php-mariadb-hosting/</code> to{' '}
                <code className="font-mono text-text-primary">public_html/</code>.
              </li>
              <li>
                Visit <code className="font-mono text-text-primary">https://yourdomain.com/php-api/setup.php</code> (or use the form right here after uploading) to configure MariaDB — or skip database for pure offline mode.
              </li>
            </ol>
          </div>
        </section>
      )}

      {/* Panel 3: Netlify / Vercel / GitHub Pages */}
      {target === 'cloud-static' && (
        <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card">
          <h3 className="text-title-3-semibold text-text-primary">
            Netlify, Vercel &amp; GitHub Pages Setup Wizard
          </h3>
          <p className="mt-1 text-body-regular text-text-secondary">
            Ready-to-upload folder on your PC:{' '}
            <code className="font-mono text-accent-500">deploy/2-netlify-vercel-github/</code> (already includes{' '}
            <code>_headers</code>, <code>_redirects</code>, and <code>vercel.json</code>).
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <strong className="text-headline-medium text-text-primary">1. Netlify</strong>
              <p className="mt-1 text-body-2-regular text-text-secondary">
                Drag and drop <code>deploy/2-netlify-vercel-github/</code> to{' '}
                <strong>app.netlify.com/drop</strong>, or run:
              </p>
              <code className="mt-2 block rounded-lg bg-background-primary-default p-2 font-mono text-caption-1-regular text-text-primary">
                npx netlify-cli deploy --prod --dir=deploy/2-netlify-vercel-github
              </code>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <strong className="text-headline-medium text-text-primary">2. Vercel</strong>
              <p className="mt-1 text-body-2-regular text-text-secondary">
                Connect your GitHub repo (Build: <code>pnpm run build</code>, Output: <code>dist</code>), or deploy directly:
              </p>
              <code className="mt-2 block rounded-lg bg-background-primary-default p-2 font-mono text-caption-1-regular text-text-primary">
                npx vercel --prod deploy/2-netlify-vercel-github
              </code>
            </div>

            <div className="rounded-2xl border border-separator-border bg-background-secondary-default p-4">
              <strong className="text-headline-medium text-text-primary">3. GitHub Pages</strong>
              <p className="mt-1 text-body-2-regular text-text-secondary">
                Push files from <code>deploy/2-netlify-vercel-github/</code> to your Pages branch. Subfolder paths already work via <code>base: './'</code>.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                { name: '_headers', content: HEADERS_TEMPLATE },
                { name: '_redirects', content: REDIRECTS_TEMPLATE },
                { name: 'vercel.json', content: VERCEL_JSON_TEMPLATE },
              ] as const
            ).map((file) => (
              <div
                key={file.name}
                className="flex flex-col justify-between rounded-2xl border border-separator-border bg-background-secondary-default p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-caption-1-semibold text-text-primary">
                    <RiCodeSSlashLine className="size-4 text-accent-500" />
                    {file.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void copyText(file.name, file.content)}
                      className="rounded-lg p-1.5 text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
                      title={`Copy ${file.name}`}
                    >
                      {copiedKey === file.name ? (
                        <RiCheckLine className="size-3.5 text-emerald-500" />
                      ) : (
                        <RiFileCopyLine className="size-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadFile(file.name, file.content)}
                      className="rounded-lg p-1.5 text-text-secondary hover:bg-background-primary-hover hover:text-text-primary"
                      title={`Download ${file.name}`}
                    >
                      <RiDownload2Line className="size-3.5" />
                    </button>
                  </div>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-background-primary-default p-2 font-mono text-caption-2-regular text-text-secondary">
                  {file.content.trim()}
                </pre>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
