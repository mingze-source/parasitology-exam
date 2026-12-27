// Holds the model off the main thread, so the page keeps responding while it works.
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1; // threads need cross-origin isolation, which would break Google sign-in
ort.env.logLevel = 'error';

export type WorkerRequest = { id: number } & ({ models: Record<string, ArrayBuffer> } | { net: string; pixels: Float32Array; width: number; height: number; outputs: string[] });
export type WorkerReply = { id: number } & ({ error: string } | { result: Record<string, { data: Float32Array; dims: readonly number[] }> });

const scope = self as unknown as { onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null; postMessage(m: WorkerReply): void };
const sessions: Record<string, ort.InferenceSession> = {};
let queue: Promise<unknown> = Promise.resolve(); // a session takes one run at a time

async function handle(m: WorkerRequest): Promise<WorkerReply> {
  try {
    if ('models' in m) {
      for (const [name, model] of Object.entries(m.models)) sessions[name] = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
      return { id: m.id, result: {} };
    }
    const out = await sessions[m.net].run({ image: new ort.Tensor('float32', m.pixels, [1, m.height, m.width, 3]) }, m.outputs);
    return { id: m.id, result: Object.fromEntries(m.outputs.map(n => [n, { data: out[n].data as Float32Array, dims: out[n].dims }])) };
  } catch (e) { return { id: m.id, error: e instanceof Error ? e.message : String(e) }; }
}
scope.onmessage = e => { queue = queue.then(async () => scope.postMessage(await handle(e.data))); };
