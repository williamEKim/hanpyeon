// 음성 모델을 화면과 따로 돌린다
import * as ort from 'onnxruntime-web/wasm';
let s: ort.InferenceSession | null = null;
const send = (m: object, t: Transferable[] = []) => (self as any).postMessage(m, t);
onmessage = async ({ data: d }) => {
  try {
    if (d.load) {
      ort.env.wasm.wasmPaths = new URL('./ort/', d.base).href; ort.env.wasm.numThreads = d.threads; const t = performance.now(); await s?.release(); s = null;
      s = await ort.InferenceSession.create(d.load, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); send({ ready: performance.now() - t, inputs: s.inputNames }); return;
    }
    const T = d.x.length, big = (a: number[]) => BigInt64Array.from(a, BigInt), t = performance.now(), feed: Record<string, ort.Tensor> = {};
    const num = (v: number, n: string) => { const m = s!.inputMetadata.find(q => q.name === n) as { shape?: readonly unknown[] } | undefined; return new ort.Tensor('float32', [v], m?.shape?.length === 0 ? [] : [1]); };
    const make: Record<string, () => ort.Tensor> = { x: () => new ort.Tensor('int64', big(d.x), [1, T]), x_lengths: () => new ort.Tensor('int64', big([T]), [1]), sid: () => new ort.Tensor('int64', big([0]), [1]), tone: () => new ort.Tensor('int64', big(d.tone), [1, T]), language: () => new ort.Tensor('int64', big(d.language), [1, T]), bert: () => new ort.Tensor('float32', new Float32Array(1024 * T), [1, 1024, T]), ja_bert: () => new ort.Tensor('float32', new Float32Array(768 * T), [1, 768, T]), noise_scale: () => num(0.6, 'noise_scale'), length_scale: () => num(1 / d.speed, 'length_scale'), noise_scale_w: () => num(0.8, 'noise_scale_w'), sdp_ratio: () => num(0.2, 'sdp_ratio') };
    for (const n of s!.inputNames) { if (!make[n]) throw new Error(`모르는 입력: ${n}`); feed[n] = make[n](); }
    const r = await s!.run(feed), a = Float32Array.from(r[s!.outputNames[0]].data as Float32Array); send({ id: d.id, audio: a, ms: performance.now() - t }, [a.buffer]);
  } catch (e) { send({ id: d.id, error: String((e as Error)?.message || e) }); }
};
