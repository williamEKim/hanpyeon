import { cpSync, mkdirSync, rmSync } from 'node:fs';
const s = 'node_modules/pdfjs-dist/', d = 'public/pdfjs/'; rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
cpSync(s + 'legacy/build/pdf.worker.min.mjs', d + 'pdf.worker.js'); for (const x of ['cmaps', 'standard_fonts', 'wasm']) cpSync(s + x, d + x, { recursive: true });
// 음성 시험 페이지(voice.html)에서만 쓰는 실행기
const o = 'public/ort/'; rmSync(o, { recursive: true, force: true }); mkdirSync(o, { recursive: true }); for (const x of ['mjs', 'wasm']) cpSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.${x}`, `${o}ort-wasm-simd-threaded.${x}`);
