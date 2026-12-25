import { load } from './load.ts'; const [f, a, b] = process.argv.slice(2); const d = await load(f);
d.blocks.forEach((x, i) => { if (x.pg! >= +a && x.pg! <= +b) console.log(i, `p${x.pg}`, x.t + (x.lv || ''), x.s.slice(0, 230)); });
