import { load } from './load.ts'; import { makePlan } from '../src/core/split.ts'; import { readFileSync, existsSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const t = Date.now(), d = await load(f), p = makePlan(d, 'auto', 5000);
  console.log('\n##', f.split('/').pop(), d.pages + 'p', d.title, '| blocks', d.blocks.length, 'heads', d.blocks.filter(b => b.t === 'h').length, 'toc', d.blocks.filter(b => b.t === 'toc').length, 'outline', d.outline.length, p.used, 'eps', p.episodes.length, Date.now() - t + 'ms', d.warnings);
  const j = f.replace('.pdf', '.json');
  if (existsSync(j)) {
    const truth: string[] = JSON.parse(readFileSync(j, 'utf8')).flatMap(([t, ps]: any) => [t, ...ps]); const got = new Map<string, number>(); d.blocks.forEach(b => got.set(b.s, (got.get(b.s) || 0) + 1));
    let ok = 0, ns = 0; const g2 = new Set(d.blocks.map(b => b.s.replace(/\s/g, ''))), miss: string[] = [];
    for (const s of truth) { if (got.has(s)) ok++; else miss.push(s); if (g2.has(s.replace(/\s/g, ''))) ns++; }
    console.log(`exact ${ok}/${truth.length}  paragraph-boundary ok ${ns}/${truth.length}`); miss.slice(0, 3).forEach(m => console.log('  MISS', m.slice(0, 160)));
    d.blocks.filter(b => !truth.includes(b.s)).slice(0, 5).forEach(b => console.log('  EXTRA', b.t, b.pg, b.s.slice(0, 160)));
  }
  console.log(p.episodes.slice(0, 14).map(e => `${e.title} [${e.chars}]`).join('\n'));
}
