import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { target: 'es2022', chunkSizeWarningLimit: 2000, modulePreload: false } });
