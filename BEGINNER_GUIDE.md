# Complete Beginner's Guide: Browser AI Studio (WebLLM + Transformers.js + Local GGUF + PHP/MariaDB)

Welcome! This guide is written for **complete beginners** who have never built or deployed a web app before. Every official tool name, file path, folder name, and command in this guide matches the exact files in your project folder.

---

## 1. How This App Works (Plain-English Overview)

Normally, AI websites (like ChatGPT) send your messages to an expensive cloud server with GPUs. **This app is different**: the AI downloads once and runs **inside your visitor's own web browser** (phone or PC).

Because the AI runs inside the browser, you have **4 ways to use it**:

| Mode | Official Library Used | Where AI Runs | Model Format | Internet Needed After First Load? |
| :--- | :--- | :--- | :--- | :--- |
| **GPU Fast Mode** | **WebLLM** (`@mlc-ai/web-llm`) | Visitor's GPU via **WebGPU** | MLC (`.mlc` weights from Hugging Face) | No (saved in Browser Cache API) |
| **CPU Fallback Mode** | **Transformers.js** (`@huggingface/transformers`) | Visitor's CPU via **WebAssembly (WASM)** | ONNX (`onnx-community/*-ONNX`) | No (saved in Browser Cache API) |
| **Local `.gguf` PC File** | **wllama** (`@wllama/wllama`) | Visitor's CPU via **WebAssembly (WASM)** | `.gguf` file picked from your PC | No (never leaves your PC) |
| **Smart Product Search** | **Transformers.js** + **Dexie.js** (`dexie`) | Visitor's browser (**Web Worker** + **IndexedDB**) | ONNX INT8 (`Xenova/all-MiniLM-L6-v2`) | No (optional sync with **MariaDB** via **PHP**) |

---

## 2. Exact Project Folder & File Map (What to Touch vs What to Upload)

**Don't worry about all the developer folders!** Whenever you run `pnpm run build`, the project automatically creates **two clean, ready-to-upload folders** inside **`deploy/`**:

### A) Ready-to-Upload Folders (ONLY upload ONE of these!)
- **`deploy/1-php-mariadb-hosting/`** ← **Upload contents to `public_html/` on Shared PHP Hosting** (cPanel, Hostinger, Namecheap, etc.)
  - Already contains `index.html`, `.htaccess`, `assets/`, `php-api/` (`schema.sql`, `config.example.php`, `products.php`), and `HOW_TO_UPLOAD.txt`.
- **`deploy/2-netlify-vercel-github/`** ← **Upload this folder to Netlify Drop, Vercel, or GitHub Pages**
  - Already contains `index.html`, `assets/`, `_headers`, `_redirects`, `vercel.json`, and `HOW_TO_UPLOAD.txt`.

### B) Source Code Folders (Stay on your PC — Do NOT upload these)
- `package.json` — Lists installed packages and commands (`dev`, `build`, `package`, `preview`).
- `MODELS.md` — Verified direct download URLs for the smallest, standard, and uncensored `.gguf` + built-in models.
- `vite.config.ts` — **Vite** build configuration (`base: './'` so it works on any domain or subfolder).
- `index.html` — The source HTML template.
- `public/.htaccess` — Source **Apache / LiteSpeed** rules copied into `dist/` and `deploy/1-php-mariadb-hosting/`.
- `scripts/package-deploy.mjs` — Script that builds the ready-to-upload `deploy/` folders.
- `src/` — All **React + TypeScript** UI (`src/App.tsx`, `src/components/TinyChat.tsx`, `src/components/AISearch.tsx`, `src/components/DeviceDiagnostics.tsx`), **Web Workers** (`src/workers/`), model config (`src/lib/models.ts`), and **Dexie.js** local database (`src/db/index.ts`).
- `php-api/` — Source **PHP PDO** + **MariaDB** files (`schema.sql`, `config.example.php`, `products.php`).
- `node_modules/` — Installed libraries (huge folder on your PC — never upload this!).
- `dist/` — Intermediate build output (copied automatically into `deploy/`).

---

## 3. First-Time Setup on Your Windows PC

### Step 1: Install Official Tools (One Time Only)
1. **Install Node.js** (includes `npm`):
   - Download the **LTS** version from the official website: `https://nodejs.org/`
   - Run the installer and keep the default options checked.
2. **Install pnpm** (the package manager used in this project):
   - Open **Windows PowerShell** (or **Command Prompt**).
   - Run:
     ```powershell
     npm install -g pnpm
     ```
3. **Verify both are installed**:
   ```powershell
   node -v
   pnpm -v
   ```
   You should see version numbers printed for both.

### Step 2: Install Project Packages (If Needed on a New PC)
Your current PC already has `node_modules/` installed. If you ever copy this project to another PC, open PowerShell inside the project folder and run:
```powershell
cd h:\CODING-ROJECTS-OCT-2026\WebLLM-BrpwserLLM
pnpm install --config.strict-dep-builds=false
```

---

## 4. Running & Testing Locally on Your PC

1. Open PowerShell in the project folder:
   ```powershell
   cd h:\CODING-ROJECTS-OCT-2026\WebLLM-BrpwserLLM
   pnpm run dev
   ```
2. PowerShell will print a local web address like:
   ```text
   Local: http://127.0.0.1:5173/
   ```
3. Hold `Ctrl` and click that link (or paste it into **Google Chrome** or **Microsoft Edge**).
4. Press `Ctrl + C` in PowerShell whenever you want to stop the local dev server.

### How to Use Each Feature in the Browser
- **Preset AI Models (Fast & Light / Balanced / Smartest):**
  1. Click one of the top pills (**Fast & Light** is best for phones and 3–4 GB RAM).
  2. Type any question at the bottom and press **Send** (or click a starter card).
  3. On the first message, the browser downloads the model from **Hugging Face** (`huggingface.co`) and saves it in browser cache. Next time, it loads offline!
  4. If your browser/GPU doesn't support **WebGPU**, **Options → Processing Mode → Automatic** falls back automatically to **CPU Mode (WASM)**.
- **Load Your Own `.gguf` File from Your PC:**
  1. Click the **Local .gguf (PC)** pill at the top of **AI Chat**.
  2. Click **Choose .gguf File** and pick a `.gguf` file on your PC.
  3. **Size rule:** Browser tabs limit memory to ~2–4 GB. Use small quantized `.gguf` files **under ~1.2 GB**.
  4. **Direct Model Download Links** (full catalog in `MODELS.md`):
     - *Smallest Standard:* SmolLM2 135M `IQ4_XS` (86.7 MB) — https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-IQ4_XS.gguf
     - *Balanced Standard:* SmolLM2 360M `Q4_K_M` (258.1 MB) — https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf
     - *Stronger Standard:* Qwen 2.5 0.5B `Q4_K_M` (468.6 MB) — https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf
     - *Smallest Uncensored (General):* Josiefied Qwen 2.5 0.5B Abliterated `Q4_0` (408.9 MB) — https://huggingface.co/Goekdeniz-Guelmez/Josiefied-Qwen2.5-0.5B-Instruct-abliterated-v1-gguf/resolve/main/josiefied-qwen2.5-0.5b-instruct-abliterated-v1.Q4_0.gguf
     - *Smallest Uncensored (Code):* Qwen 2.5 Coder 0.5B Abliterated `IQ4_XS` (333.2 MB) — https://huggingface.co/bartowski/Qwen2.5-Coder-0.5B-Instruct-abliterated-GGUF/resolve/main/Qwen2.5-Coder-0.5B-Instruct-abliterated-IQ4_XS.gguf
     - *1B Uncensored:* Llama 3.2 1B Abliterated `Q4_K_M` (770.3 MB) — https://huggingface.co/mradermacher/llama-3.2-1b-abliterated-GGUF/resolve/main/llama-3.2-1b-abliterated.Q4_K_M.gguf
- **Smart Product Search:**
  1. Click the **Smart Search** tab at the top.
  2. Click a quick search pill (for example, `cold weather jacket and gloves`) or type your own phrase.
  3. The browser downloads the tiny 23 MB **Xenova/all-MiniLM-L6-v2** model once, indexes the products into **IndexedDB**, and ranks matches by meaning.
  4. Click **Ask AI About These Results** to send those products straight into **AI Chat**.

---

## 5. Option A: Deploy to Your Shared PHP + MariaDB Hosting (cPanel / DirectAdmin)

You do **not** need Node.js on your hosting server. You build the static website on your PC, then upload the `dist/` folder and `php-api/` folder.

### Step 1: Build the Ready-to-Upload Folders on Your PC
Run in PowerShell:
```powershell
cd h:\CODING-ROJECTS-OCT-2026\WebLLM-BrpwserLLM
pnpm run build
```
This automatically builds and refreshes **`deploy/1-php-mariadb-hosting/`** with everything you need (`index.html`, `.htaccess`, `assets/`, and `php-api/`).

### Step 2: Create Your MariaDB Database (Optional — Only Needed for Shared ERP Data)
If you only want the AI chat & demo offline search, **skip Steps 2 and 3**. If you want real products stored in **MariaDB**:
1. Log into your hosting control panel (e.g., **cPanel**).
2. Open **MySQL® Databases** (or **MariaDB Databases**):
   - Create a database (e.g., `myuser_erp`).
   - Create a database user with a strong password (e.g., `myuser_ai`).
   - Add that user to the database with **ALL PRIVILEGES**.
3. Open **phpMyAdmin**, click your new database on the left, open the **Import** tab, and upload:
   - `deploy/1-php-mariadb-hosting/php-api/schema.sql`
   This creates the `products` table and inserts 6 starter items.

### Step 3: Configure `php-api/config.php`
1. Inside `deploy/1-php-mariadb-hosting/php-api/` (or directly in cPanel File Manager after uploading), copy `config.example.php` to **`config.php`**.
2. Edit `config.php` with your real MariaDB details from Step 2:
   ```php
   return [
       'db_host' => 'localhost',
       'db_port' => 3306,
       'db_name' => 'myuser_erp',
       'db_user' => 'myuser_ai',
       'db_pass' => 'YOUR_STRONG_PASSWORD',
       'charset' => 'utf8mb4',
       'cors_origin' => 'https://yourdomain.com',
   ];
   ```

### Step 4: Upload Everything Inside `deploy/1-php-mariadb-hosting/` to `public_html/`
Using **cPanel File Manager** or **FileZilla (FTP/SFTP)**:
1. Open `public_html/` (or create a subfolder like `public_html/ai/`).
2. Upload **everything INSIDE `deploy/1-php-mariadb-hosting/`** (`index.html`, `.htaccess`, `assets/`, and `php-api/`) into `public_html/` (or `public_html/ai/`).
   - *Note:* In cPanel File Manager, click **Settings → Show Hidden Files (dotfiles)** so you can verify `.htaccess` is uploaded.

### Step 5: Enable HTTPS & Connect MariaDB in the UI
1. In cPanel, open **SSL/TLS Status** (or **Let's Encrypt**) and make sure your domain uses **`https://`** (WebGPU and browser offline caching require HTTPS!).
2. Visit `https://yourdomain.com/` (or `https://yourdomain.com/ai/`).
3. To enable MariaDB sync in the app:
   - Go to **Smart Search** → click the **Offline IndexedDB** pill at the top-right → change **Catalog Storage Source** to **PHP + MariaDB Backend** → click **Sync from MariaDB Now**.

---

## 6. Option B: Free Cloud Hosting Options (No Shared Hosting Needed)

For any of these, first run `pnpm run build` so **`deploy/2-netlify-vercel-github/`** is up to date!

### 1. Netlify (Quick Drag-and-Drop or CLI)
1. Go to `https://app.netlify.com/drop` and drag-and-drop the **`deploy/2-netlify-vercel-github/`** folder onto the page (already includes `_headers` and `_redirects`).
2. *(Tip: If browser drag-and-drop stalls on the 26 MB `.wasm` file, run inside `deploy/2-netlify-vercel-github/`: `npx netlify-cli deploy --prod --dir=.`)*

### 2. Vercel (Easiest Free Cloud Hosting — Personal / Non-Commercial)
1. Push your project folder to a free **GitHub** repository (do not upload `php-api/config.php` with passwords!).
2. Go to `https://vercel.com/` and sign in with GitHub → **Add New Project** → import your repo.
3. Verify settings:
   - **Framework Preset:** `Vite`
   - **Install Command:** `pnpm install --config.strict-dep-builds=false`
   - **Build Command:** `pnpm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**. Vercel gives you a live `https://...vercel.app` link!
   - *Note:* Vercel's free **Hobby** tier is for personal/non-commercial use (100 GB/month bandwidth).

### 2. GitHub Pages (Free for Public Open-Source Repositories)
1. Push your code to a **public** GitHub repository.
2. Go to **Settings → Pages → Build and deployment → Source: GitHub Actions**, choose the static Vite workflow, and set build command `pnpm run build` and upload path `dist`.
3. Your app is live at `https://<username>.github.io/<repo-name>/` (`base: './'` in `vite.config.ts` already makes subfolder URLs work automatically!).

### 3. Cloudflare Pages (Free & Commercial-Friendly, with One File-Size Note)
- **Cloudflare Pages** (`https://pages.cloudflare.com/`) offers unlimited static bandwidth and allows commercial use.
- **Important note:** Cloudflare Pages has a **25 MiB per-file limit**. In our current build, `@huggingface/transformers`'s `dist/assets/ort-wasm-simd-threaded.asyncify-*.wasm` is ~25.6 MiB, which is slightly above 25 MiB. If you specifically want Cloudflare Pages later, configure Transformers.js `env.backends.onnx.wasm.wasmPaths` to load that WASM file from CDN instead of bundling it inside `dist/assets/`.

---

## 7. Quick Troubleshooting for Beginners

- **Error: `401 Unauthorized` from Hugging Face:**
  - Make sure you're running the latest build (`pnpm run build` / `pnpm run dev`). All preset ONNX repos in `src/lib/models.ts` use verified public `-ONNX` repo names.
- **Button says `CPU Mode` instead of `GPU Ready`:**
  - Your browser or graphics driver does not currently expose **WebGPU**. The app still works automatically using **CPU Mode (WASM)** or **Local `.gguf`**.
- **Slow first response:**
  - The very first time you load a model, your browser downloads 23 MB (search) or 150–380 MB (chat) and saves it to browser cache. Every launch after that is fast and works offline.
- **Local `.gguf` fails to load or crashes the tab:**
  - The `.gguf` file is likely too large for browser tab RAM (try a smaller `Q4_K_M` model under ~1.5 GB) or is not a valid `.gguf` file.
- **MariaDB says `config.php not found`:**
  - Copy `php-api/config.example.php` to `php-api/config.php` on your PHP server and enter your MariaDB database name, username, and password.
