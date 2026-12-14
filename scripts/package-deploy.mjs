import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distDir = join(rootDir, 'dist');
const phpApiDir = join(rootDir, 'php-api');
const deployDir = join(rootDir, 'deploy');

const phpDeployDir = join(deployDir, '1-php-mariadb-hosting');
const staticDeployDir = join(deployDir, '2-netlify-vercel-github');

if (!existsSync(distDir)) {
  console.error('Error: dist/ does not exist. Run vite build first.');
  process.exit(1);
}

// Clean old deploy packages so there are never stale files
rmSync(deployDir, { recursive: true, force: true });
mkdirSync(phpDeployDir, { recursive: true });
mkdirSync(staticDeployDir, { recursive: true });

// 1) Package 1: Shared PHP + MariaDB Hosting (cPanel / DirectAdmin / FileZilla)
cpSync(distDir, phpDeployDir, { recursive: true });
if (existsSync(phpApiDir)) {
  cpSync(phpApiDir, join(phpDeployDir, 'php-api'), { recursive: true });
}

writeFileSync(
  join(phpDeployDir, 'HOW_TO_UPLOAD.txt'),
  `SHARED PHP + MARIADB HOSTING — READY-TO-UPLOAD FOLDER
=====================================================

Upload EVERYTHING inside this folder ("1-php-mariadb-hosting") into your server's
"public_html/" folder (or a subfolder like "public_html/ai/").

1. Upload index.html, .htaccess, assets/, and php-api/ into public_html/
   (In cPanel File Manager, enable "Show Hidden Files" so you can see .htaccess)
2. Make sure HTTPS (SSL / AutoSSL / Let's Encrypt) is enabled for your domain.
3. Optional (only if you want MariaDB product database instead of browser demo data):
   - Open phpMyAdmin and import: php-api/schema.sql
   - Rename php-api/config.example.php -> php-api/config.php and enter your MariaDB password.
   - In the website UI -> Smart Search -> click "Offline IndexedDB" -> select "PHP + MariaDB Backend".
`
);

// 2) Package 2: Netlify / Vercel / GitHub Pages (Pure Static Hosting)
cpSync(distDir, staticDeployDir, { recursive: true });
// Remove Apache-only .htaccess from the static cloud bundle
rmSync(join(staticDeployDir, '.htaccess'), { force: true });

writeFileSync(
  join(staticDeployDir, '_headers'),
  `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: credentialless

/sw.js
  Cache-Control: no-cache, no-store, must-revalidate

/*.wasm
  Content-Type: application/wasm
  Cache-Control: public, max-age=2592000

/assets/*
  Cache-Control: public, max-age=2592000, immutable
`
);

writeFileSync(
  join(staticDeployDir, '_redirects'),
  `/*  /index.html  200
`
);

writeFileSync(
  join(staticDeployDir, 'vercel.json'),
  JSON.stringify(
    {
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
            { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
          ],
        },
        {
          source: '/sw.js',
          headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
        },
        {
          source: '/assets/(.*)\\.wasm',
          headers: [
            { key: 'Content-Type', value: 'application/wasm' },
            { key: 'Cache-Control', value: 'public, max-age=2592000, immutable' },
          ],
        },
      ],
    },
    null,
    2
  ) + '\n'
);

writeFileSync(
  join(staticDeployDir, 'HOW_TO_UPLOAD.txt'),
  `NETLIFY / VERCEL / GITHUB PAGES — READY-TO-UPLOAD FOLDER
========================================================

- NETLIFY DROP:
  1. Go to https://app.netlify.com/drop
  2. Drag and drop THIS ENTIRE FOLDER ("2-netlify-vercel-github") onto the page.
  (Note: if browser drag-and-drop stalls on the 26MB .wasm file, use Netlify CLI:
   npx netlify-cli deploy --prod --dir=.)

- VERCEL CLI:
  Run inside this folder: npx vercel --prod

- GITHUB PAGES:
  Upload all files inside this folder (index.html, assets/, etc.) to your GitHub Pages branch/repo.
`
);

writeFileSync(
  join(deployDir, 'README.txt'),
  `WHICH FOLDER SHOULD I UPLOAD?
=============================

1) deploy/1-php-mariadb-hosting/
   -> Use this for Shared PHP Hosting (cPanel, Hostinger, Namecheap, GoDaddy, Bluehost, etc.)
   -> Contains: index.html, .htaccess, assets/, php-api/ (schema.sql, config.example.php, products.php)

2) deploy/2-netlify-vercel-github/
   -> Use this for Netlify, Vercel, or GitHub Pages
   -> Contains: index.html, assets/, _headers, _redirects, vercel.json

Re-run "pnpm run build" anytime after editing code to refresh both folders automatically.
`
);

console.log('Created ready-to-upload packages in deploy/:');
console.log('  - deploy/1-php-mariadb-hosting/');
console.log('  - deploy/2-netlify-vercel-github/');
