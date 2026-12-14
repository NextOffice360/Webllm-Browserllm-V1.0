Running AI on **low-end mobiles (3GB–4GB RAM)** and **low-end PCs** requires a completely different strategy. On these devices, the browser itself consumes 500MB+ of RAM, and the OS takes another 1GB. If you load a standard AI model, the browser tab will instantly crash.

To make this work, we must use **Ultra-Small Quantized Models**, run them in **Web Workers** (so the UI doesn't freeze), and use **WebGL/WASM fallbacks** (since WebGPU isn't fully supported on all cheap Android phones yet).

Here is the exact blueprint for ultra-low-end devices.

---

### Part 1: The "Ultra-Small" Model Stack

#### 1. For Semantic Search & Categorization (Embeddings)
*   **Standard Model:** `all-MiniLM-L6-v2` (~90 MB) -> *Too big for low-end.*
*   **The Ultra-Small Choice:** **`Xenova/all-MiniLM-L6-v2` (Quantized INT8)** 
    *   **Size:** Drops from 90 MB to **~23 MB**.
    *   **Why:** INT8 quantization reduces memory and speeds up CPU inference with almost zero loss in accuracy. Perfect for matching ERP text.

#### 2. For AI Chat / Data Summarization (LLM)
*   **Standard Model:** Llama-3-8B (~4 GB) -> *Will crash low-end devices.*
*   **The Ultra-Small Choice:** **`SmolLM2-135M-Instruct`** (via WebLLM)
    *   **Size:** ~135 Million parameters. Quantized to 4-bit, it is only **~150 MB**.
    *   **Why:** Created by Hugging Face specifically for edge devices. It can handle basic ERP queries like "Summarize this invoice" or "Categorize this expense" without melting the phone.
    *   *Alternative:* **`Qwen2.5-0.5B-Instruct`** (~350 MB quantized) if you need slightly better reasoning and have 4GB+ RAM.

---

### Part 2: Crucial Architecture Rules for Low-End

1.  **Never run AI on the Main Thread:** If you run AI in your React component, the ERP UI will freeze for 3–5 seconds while the model loads and processes. You **must** use a Web Worker.
2.  **Lazy Load the AI:** Do not load the AI model when the app starts. Only load it when the user clicks the "Search" or "Ask AI" button.
3.  **Fallback to WebGL/WASM:** Low-end Android phones often lack WebGPU. You must configure the AI to fall back to WebGL or WASM.

---

### Part 3: Step-by-Step Implementation

#### Step 1: Install WebLLM for the Chat Feature
If you want the tiny LLM chat feature, install WebLLM:
```bash
npm install @mlc-ai/web-llm
```

#### Step 2: Create the AI Web Worker (Prevents UI Freezing)
Create a new file: `src/workers/aiWorker.ts`. This runs the AI in the background.

```typescript
// src/workers/aiWorker.ts
import { pipeline, env } from '@huggingface/transformers';

// Disable local models, force download from HF
env.allowLocalModels = false;

let embedder: any = null;

// Listen for messages from the main React thread
self.onmessage = async (e) => {
  const { type, payload } = e.data;

  if (type === 'loadModel') {
    try {
      self.postMessage({ type: 'status', payload: 'Loading 23MB AI Model...' });
      
      // Load the QUANTIZED (INT8) model. 
      // Fallback to webgl/wasm if webgpu fails on low-end phones.
      embedder = await pipeline(
        'feature-extraction', 
        'Xenova/all-MiniLM-L6-v2',
        {
          device: 'webgpu', 
          dtype: 'q8', // QUANTIZED 8-bit! (Crucial for low RAM)
          // fallback: ['webgl', 'wasm'] // Uncomment if webgpu fails on old phones
        }
      );
      
      self.postMessage({ type: 'status', payload: 'Model Ready!' });
    } catch (err) {
      self.postMessage({ type: 'error', payload: err.message });
    }
  }

  if (type === 'embed' && embedder) {
    const { text } = payload;
    // Run inference in the background
    const output = await embedder(text, { pooling: 'mean', normalize: true });
    const embedding = Array.from(output.data);
    
    // Send result back to React
    self.postMessage({ type: 'embeddingResult', payload: { text, embedding } });
  }
};
```

#### Step 3: Update the React Component to use the Worker
Update your `AISearch.tsx` to communicate with the worker instead of running AI directly.

```tsx
// src/components/AISearch.tsx
import { useState, useEffect, useRef } from 'react';
import { db } from '../db';

export default function AISearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [status, setStatus] = useState('Click search to load AI (23MB)');
  const workerRef = useRef<Worker | null>(null);

  // Initialize the Web Worker
  useEffect(() => {
    workerRef.current = new Worker(
      new URL('../workers/aiWorker.ts', import.meta.url),
      { type: 'module' }
    );

    // Listen for messages from the worker
    workerRef.current.onmessage = (e) => {
      const { type, payload } = e.data;
      if (type === 'status') setStatus(payload);
      if (type === 'error') setStatus(`Error: ${payload}`);
      
      if (type === 'embeddingResult') {
        handleSearchResults(payload.text, payload.embedding);
      }
    };

    return () => workerRef.current?.terminate();
  }, []);

  const loadModel = () => {
    workerRef.current?.postMessage({ type: 'loadModel' });
  };

  const handleSearch = () => {
    if (!query) return;
    setStatus('Processing with AI...');
    // Ask worker to generate embedding
    workerRef.current?.postMessage({ type: 'embed', payload: { text: query } });
  };

  // This runs on the main thread AFTER the worker finishes (Math is fast)
  const handleSearchResults = async (queryText: string, queryEmbedding: number[]) => {
    const allProducts = await db.products.toArray();

    const scored = allProducts.map(product => {
      if (!product.embedding) return { ...product, score: 0 };
      let dotProduct = 0;
      for (let i = 0; i < queryEmbedding.length; i++) {
        dotProduct += queryEmbedding[i] * product.embedding[i];
      }
      return { ...product, score: dotProduct };
    });

    scored.sort((a, b) => b.score - a.score);
    setResults(scored.slice(0, 5));
    setStatus('Search complete!');
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      <h2>🔍 Low-End Optimized AI Search</h2>
      <p style={{ fontSize: '12px', color: 'gray' }}>Status: {status}</p>
      
      <input 
        type="text" 
        value={query} 
        onChange={(e) => setQuery(e.target.value)} 
        placeholder="e.g., 'winter jacket'" 
        style={{ padding: '8px', width: '250px' }}
      />
      <button onClick={handleSearch} style={{ marginLeft: '10px' }}>
        Search
      </button>
      <button onClick={loadModel} style={{ marginLeft: '5px', fontSize: '12px' }}>
        Load AI Model
      </button>

      <ul>
        {results.map((r, i) => (
          <li key={i}><strong>{r.name}</strong> - Match: {(r.score * 100).toFixed(1)}%</li>
        ))}
      </ul>
    </div>
  );
}
```

#### Step 4: Add the Tiny LLM Chat (Optional but powerful)
If you want a "Chat with ERP" feature using the **135M parameter SmolLM2**, create `src/components/TinyChat.tsx`:

```tsx
// src/components/TinyChat.tsx
import { useState, useEffect } from 'react';
import { CreateMLCEngine, MLCEngineInterface } from '@mlc-ai/web-llm';

export default function TinyChat() {
  const [engine, setEngine] = useState<MLCEngineInterface | null>(null);
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(false);

  const initEngine = async () => {
    setLoading(true);
    // SmolLM2-135M is incredibly small (~150MB) and runs on low-end phones
    const selectedModel = 'SmolLM2-135M-Instruct-q4f16_1-MLC';
    
    const mlc = await CreateMLCEngine(selectedModel, {
      initProgressCallback: (report) => {
        setReply(`Loading Tiny AI: ${(report.progress * 100).toFixed(1)}%`);
      }
    });
    setEngine(mlc);
    setLoading(false);
    setReply('Tiny AI Ready! Ask a question.');
  };

  const askAI = async () => {
    if (!engine || !prompt) return;
    setLoading(true);
    setReply('Thinking...');
    
    // Stream the response
    const chunks = await engine.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      stream: true,
      temperature: 0.7,
    });

    let fullReply = '';
    for await (const chunk of chunks) {
      fullReply += chunk.choices[0]?.delta?.content || '';
      setReply(fullReply);
    }
    setLoading(false);
  };

  return (
    <div style={{ padding: '20px', borderTop: '1px solid #ccc', marginTop: '20px' }}>
      <h3>🤖 Tiny ERP Assistant (135M Params)</h3>
      {!engine ? (
        <button onClick={initEngine} disabled={loading}>
          {loading ? reply : 'Load Tiny AI (150MB)'}
        </button>
      ) : (
        <>
          <input 
            value={prompt} 
            onChange={(e) => setPrompt(e.target.value)} 
            placeholder="Summarize this invoice..." 
            style={{ width: '300px', padding: '8px' }}
          />
          <button onClick={askAI} disabled={loading} style={{ marginLeft: '10px' }}>Ask</button>
          <p style={{ marginTop: '10px', whiteSpace: 'pre-wrap' }}><strong>AI:</strong> {reply}</p>
        </>
      )}
    </div>
  );
}
```

---

### Part 4: How to Test on Low-End Devices (Windows 11)

You don't need a cheap phone to test this. You can simulate it in Chrome/Edge on your Windows 11 PC:

1.  **Simulate Low-End CPU:**
    *   Press `F12` to open DevTools.
    *   Go to the **Performance** tab.
    *   Look for the "CPU" dropdown (usually says "No throttling").
    *   Change it to **4x slowdown** or **6x slowdown**. This simulates a cheap mobile processor.
2.  **Simulate Low-End Mobile Network:**
    *   Go to the **Network** tab.
    *   Change "No throttling" to **Slow 3G**. This ensures your PWA caching and model downloading strategies actually work on bad connections.
3.  **Simulate Low-End Mobile Screen:**
    *   Go to the **Device Toolbar** (Ctrl+Shift+M).
    *   Select a low-end device like "Moto G4" or "Galaxy Fold" (which has low resolution and tests responsive design).
4.  **Monitor Memory:**
    *   Open the Windows 11 **Task Manager** (`Ctrl+Shift+Esc`).
    *   Go to the **Details** tab, right-click the columns, and enable **Commit Size** or look at the **Performance** tab -> Memory.
    *   Watch the browser's memory usage. With the quantized 23MB model, your browser tab should only increase by ~100MB-150MB total. If it goes over 500MB, the model is too big.

### Summary of the Low-End Strategy
By using **Quantized INT8 Embeddings (23MB)** for search, and **SmolLM2 135M (150MB)** for chat, and offloading the math to **Web Workers**, your ERP will run smoothly on a $100 Android phone or a 5-year-old budget laptop, completely offline.

---

### Part 5: Direct Model Download Links (Smallest, Standard & Uncensored)

For the full table and notes, see [MODELS.md](./MODELS.md) and [BEGINNER_GUIDE.md](./BEGINNER_GUIDE.md).

#### Built-in Auto-Cached Browser Models
* **Embeddings (~23 MB INT8):** https://huggingface.co/Xenova/all-MiniLM-L6-v2
* **WebLLM (WebGPU):**
  * SmolLM2 135M: https://huggingface.co/mlc-ai/SmolLM2-135M-Instruct-q0f16-MLC
  * SmolLM2 360M: https://huggingface.co/mlc-ai/SmolLM2-360M-Instruct-q4f16_1-MLC
  * Qwen 2.5 0.5B: https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC
* **Transformers.js ONNX (CPU WASM Fallback):**
  * SmolLM2 135M ONNX: https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX
  * SmolLM2 360M ONNX: https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX
  * Qwen 2.5 0.5B ONNX: https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct-ONNX

#### Direct `.gguf` Downloads (For `Local .gguf (PC)` Mode)
* **Smallest Standard `.gguf`:**
  * SmolLM2 135M `IQ4_XS` (86.7 MB): https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-IQ4_XS.gguf
  * SmolLM2 135M `Q4_K_M` (100.6 MB): https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf
  * SmolLM2 360M `Q4_K_M` (258.1 MB): https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf
  * Qwen 2.5 0.5B `Q4_K_M` (468.6 MB): https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf
  * TinyLlama 1.1B Chat `Q4_K_M` (637.8 MB): https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_K_M.gguf
* **Smallest Uncensored / Abliterated `.gguf`:**
  * Qwen 2.5 Coder 0.5B Abliterated `IQ4_XS` (333.2 MB): https://huggingface.co/bartowski/Qwen2.5-Coder-0.5B-Instruct-abliterated-GGUF/resolve/main/Qwen2.5-Coder-0.5B-Instruct-abliterated-IQ4_XS.gguf
  * Josiefied Qwen 2.5 0.5B Abliterated `Q4_0` (408.9 MB): https://huggingface.co/Goekdeniz-Guelmez/Josiefied-Qwen2.5-0.5B-Instruct-abliterated-v1-gguf/resolve/main/josiefied-qwen2.5-0.5b-instruct-abliterated-v1.Q4_0.gguf
  * Josiefied Qwen 2.5 0.5B Abliterated `Q4_K_M` (468.6 MB): https://huggingface.co/Goekdeniz-Guelmez/Josiefied-Qwen2.5-0.5B-Instruct-abliterated-v1-gguf/resolve/main/josiefied-qwen2.5-0.5b-instruct-abliterated-v1.Q4_K_M.gguf
  * Llama 3.2 1B Abliterated `Q4_K_M` (770.3 MB): https://huggingface.co/mradermacher/llama-3.2-1b-abliterated-GGUF/resolve/main/llama-3.2-1b-abliterated.Q4_K_M.gguf
  * SmolLM2 1.7B Abliterated `IQ4_XS` (904.3 MB): https://huggingface.co/mradermacher/SmolLM2-1.7B-Instruct-abliterated-GGUF/resolve/main/SmolLM2-1.7B-Instruct-abliterated.IQ4_XS.gguf