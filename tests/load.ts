import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync } from 'node:fs';
import { importPdf } from '../src/core/pdf.ts';
const R = new URL('../node_modules/pdfjs-dist/', import.meta.url).pathname;
export async function load(f: string) {
  const pdf = await (pdfjs as any).getDocument({ data: new Uint8Array(readFileSync(f)), cMapUrl: R + 'cmaps/', cMapPacked: true, standardFontDataUrl: R + 'standard_fonts/', wasmUrl: R + 'wasm/', verbosity: 0 }).promise;
  return importPdf(pdf, 'x', undefined, (pdfjs as any).OPS);
}
