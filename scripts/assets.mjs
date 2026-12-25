import { cpSync, mkdirSync, rmSync } from 'node:fs';
const s = 'node_modules/pdfjs-dist/', d = 'public/pdfjs/'; rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
cpSync(s + 'legacy/build/pdf.worker.min.mjs', d + 'pdf.worker.js'); for (const x of ['cmaps', 'standard_fonts', 'wasm']) cpSync(s + x, d + x, { recursive: true });
