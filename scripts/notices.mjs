// 배포본에 들어가는 글꼴과 라이브러리의 고지문을 모은다 (THIRD_PARTY_NOTICES.txt, public/notices.txt)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(f, 'utf8').replace(/\r/g, '').trim(), sec = (t, b) => `${'='.repeat(72)}\n${t}\n${'='.repeat(72)}\n\n${b}\n`, out = [];
for (const f of readdirSync('licenses').filter(x => x.endsWith('-OFL.txt')).sort()) out.push(sec(`Font: ${f.replace('-OFL.txt', '')}`, read('licenses/' + f)));
const lock = JSON.parse(read('package-lock.json')).packages;
for (const [p, v] of Object.entries(lock).sort(([a], [b]) => a < b ? -1 : 1)) {
  if (!p || v.dev || v.optional || /ridi-batang|pretendard/.test(p)) continue;
  const ort = /onnxruntime-(web|common)$/.test(p), f = readdirSync(p).find(x => /^(licen[cs]e|copying)/i.test(x)), n = p.split('node_modules/').pop();
  const readme = !f && readdirSync(p).find(x => /^readme/i.test(x)), body = ort ? read('licenses/onnxruntime-LICENSE.txt') : f ? read(`${p}/${f}`) : (readme ? read(`${p}/${readme}`).split(/^#+\s*license\s*$/im)[1]?.trim() : '');
  // onnxruntime-web의 하위 패키지로 원문 파일이 없고, 배포본에도 들어가지 않는다 (WebGL 실행기에서만 쓴다)
  if (!body && n === 'guid-typescript') { out.push(sec(`${n} ${v.version} (${v.license})`, 'License: ISC (declared in package.json). Not included in the distributed files.\nhttps://github.com/NicolasDeveloper/guid-typescript')); continue; }
  if (!body) throw new Error(`라이선스 원문을 찾지 못함: ${n}`);
  out.push(sec(`${n} ${v.version} (${v.license})`, body));
}
for (const d of ['cmaps', 'standard_fonts', 'wasm']) for (const f of readdirSync(`node_modules/pdfjs-dist/${d}`).filter(x => /^LICENSE/.test(x)).sort()) out.push(sec(`pdfjs-dist/${d}: ${f}`, read(`node_modules/pdfjs-dist/${d}/${f}`)));
// 패키지에 원문이 없어 따로 보관하는 것들
out.push(sec('onnxruntime: ThirdPartyNotices.txt', read('licenses/onnxruntime-ThirdPartyNotices.txt')));
out.push(sec('MeloTTS (MIT) - symbol table used in src/voice/g2p.ts. The voice model is downloaded separately by the user from huggingface.co/gnyong/melotts-kr-onnx (MIT) and is not included.', read('licenses/MeloTTS-LICENSE.txt')));
out.push(sec('g2pkk (Apache-2.0) - src/voice/g2p-rules.json, src/voice/g2p.ts, modified', `https://github.com/harmlessman/g2pkk, based on g2pK by Kyubyong Park\n\n${read('LICENSE')}`));
const t = out.join('\n'); writeFileSync('THIRD_PARTY_NOTICES.txt', t); writeFileSync('public/notices.txt', `${read('NOTICE')}\n\n${read('LICENSE')}\n\n${t}`);
console.log('notices:', out.length);
