// El cálculo, sin nada de la página. Se ejecuta dentro del worker.
import * as ort from './onnxruntime-web.mjs';
import { Fonemas, trozos } from './fonemas.js';

/** Descomprime si viene en gzip. Algunos servidores ya lo entregan descomprimido. */
async function abrir(b) {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** leer(nombre) devuelve los bytes de 'modelo' o de un archivo de datos/. */
export async function crearNucleo(leer) {
  const [voz, red, tabla, reglas, motor] = await Promise.all(['modelo', 'fonemas.onnx.gz', 'fonemas.json.gz', 'normalizar.wasm.gz', 'onnxruntime.wasm.gz'].map(async n => abrir(await leer(n))));
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = motor.buffer; ort.env.logLevel = 'error';
  const norm = (await WebAssembly.instantiate(reglas)).instance.exports;
  const g2p = await ort.InferenceSession.create(red), tts = await ort.InferenceSession.create(voz);
  const fon = new Fonemas(JSON.parse(new TextDecoder().decode(tabla)), async (c, p, f, t) =>
    (await g2p.run({ chars: new ort.Tensor('int64', c, [f, t]), pad: new ort.Tensor('bool', p, [f, t]) }))[g2p.outputNames[0]]);

  /** Números, fechas, monedas y siglas, en palabras. */
  function normalizar(s) {
    const b = new TextEncoder().encode(s), p = norm.alloc(b.length); new Uint8Array(norm.memory.buffer, p, b.length).set(b);
    const q = norm.normalize(p, b.length), n = new DataView(norm.memory.buffer).getUint32(q, true);
    const r = new TextDecoder().decode(new Uint8Array(norm.memory.buffer, q + 4, n)); norm.liberar(q, n + 4); return r;
  }
  return {
    normalizar,
    fonetizar: s => fon.fonemas(normalizar(s)),
    /** El texto en trozos que caben en el modelo. Los fonemas van uno por línea. */
    partir: (s, enFonemas) => enFonemas
      ? s.split(/\n+/).flatMap(l => l.match(/.{1,350}(?=\s|$)|.{1,350}/gu) || []).map(l => l.trim()).filter(l => /\p{L}/u.test(l))
      : trozos(s),
    async decir(fonemas, voz, velocidad) {
      const ids = fon.ids(fonemas);
      const r = await tts.run({
        input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
        speed: new ort.Tensor('float32', Float32Array.of(velocidad), [1]),
        voice: new ort.Tensor('int64', BigInt64Array.of(BigInt(voz)), [1]),
      });
      return r[tts.outputNames[0]].data;
    },
  };
}
