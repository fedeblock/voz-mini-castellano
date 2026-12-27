// Worker: descarga las piezas y atiende las peticiones de una en una.
import { crearNucleo } from './nucleo.js';

let nucleo, cola = Promise.resolve();
const canceladas = new Set();

async function preparar({ modelo, datos }) {
  const visto = new Map(), total = new Map();
  const avisar = () => { const s = m => [...m.values()].reduce((a, b) => a + b, 0); postMessage({ tipo: 'avance', bytes: s(visto), total: total.size === 5 ? s(total) : 0 }); };
  nucleo = await crearNucleo(async nombre => {
    const url = nombre === 'modelo' ? modelo : new URL(nombre, datos), r = await fetch(url);
    if (!r.ok) throw Error(`No se ha podido descargar ${url} (${r.status})`);
    // Si el servidor comprime la respuesta, Content-Length no es el tamaño que se recibe
    total.set(nombre, r.headers.get('content-encoding') ? 0 : +r.headers.get('content-length') || 0);
    const lector = r.body.getReader(), partes = []; let n = 0;
    for (;;) { const { done, value } = await lector.read(); if (done) break; partes.push(value); n += value.length; visto.set(nombre, n); avisar(); }
    total.set(nombre, n); avisar();
    const b = new Uint8Array(n); let k = 0; for (const p of partes) { b.set(p, k); k += p.length; }
    return b;
  });
}

async function leer({ id, texto, voz, velocidad, enFonemas }) {
  for (const trozo of nucleo.partir(texto, enFonemas)) {
    await new Promise(r => setTimeout(r));                                        // deja entrar los mensajes de cancelar
    if (canceladas.has(id)) break;
    const fonemas = enFonemas ? trozo : await nucleo.fonetizar(trozo), audio = await nucleo.decir(fonemas, voz, velocidad);
    postMessage({ tipo: 'trozo', id, valor: { audio, texto: enFonemas ? null : trozo, fonemas } }, [audio.buffer]);
  }
  canceladas.delete(id);
}
const tareas = {
  preparar, leer,
  fonemas: async ({ texto }) => { const F = []; for (const t of nucleo.partir(texto, false)) F.push(await nucleo.fonetizar(t)); return F.join('\n'); },
};
onmessage = ({ data }) => {
  if (data.tipo === 'cancelar') return canceladas.add(data.id);
  cola = cola.then(() => tareas[data.tipo](data)).then(valor => postMessage({ tipo: 'fin', id: data.id, valor }), e => postMessage({ tipo: 'error', id: data.id, mensaje: String(e?.message ?? e) }));
};
