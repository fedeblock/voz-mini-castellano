// Motor de voz en castellano para el navegador.
export const FRECUENCIA = 24000;
/** El modelo no forma parte de este repositorio y tiene su propia licencia: CC BY-NC 4.0, solo uso no comercial. */
export const MODELO = 'https://huggingface.co/FedeBlock/voz-mini-castellano/resolve/main/voz-mini-castellano.onnx';

/**
 * Descarga las piezas y prepara el modelo en un worker.
 * @param {object} [opciones]
 * @param {string|URL} [opciones.modelo]   Dirección del modelo .onnx, también en .gz.
 * @param {Object<string, number>} [opciones.voces]   Nombre de cada voz y su número en el modelo.
 * @param {string|URL} [opciones.datos]   Carpeta datos/, si no está junto a src/.
 * @param {(a: {bytes: number, total: number}) => void} [opciones.alAvanzar]   total es 0 mientras no se conoce.
 */
export async function crearVoz({ modelo = MODELO, voces = { alicia: 0, borja: 1 }, datos = new URL('../datos/', import.meta.url), alAvanzar } = {}) {
  const w = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
  const abiertas = new Map(); let siguiente = 0, roto = null;
  const romper = e => { roto ??= e; for (const p of abiertas.values()) p.error(roto); abiertas.clear(); w.terminate(); };
  w.onerror = e => romper(Error(e.message || 'No se ha podido abrir el worker'));
  w.onmessage = ({ data: d }) => {
    if (d.tipo === 'avance') return alAvanzar?.({ bytes: d.bytes, total: d.total });
    const p = abiertas.get(d.id); if (!p) return;
    if (d.tipo === 'trozo') return p.trozo(d.valor);
    abiertas.delete(d.id); d.tipo === 'fin' ? p.fin(d.valor) : p.error(Error(d.mensaje));
  };
  const pedir = (mensaje, p) => { if (roto) throw roto; const id = siguiente++; abiertas.set(id, p); w.postMessage({ ...mensaje, id }); return id; };
  const tarea = mensaje => new Promise((fin, error) => pedir(mensaje, { fin, error }));

  function numero(voz) {
    const n = typeof voz === 'number' ? voz : voces[voz];
    if (!Number.isInteger(n)) throw Error(`No existe la voz «${voz}». Voces: ${Object.keys(voces).join(', ')}`);
    return n;
  }

  const base = u => new URL(u, document.baseURI).href;
  try { await tarea({ tipo: 'preparar', modelo: base(modelo), datos: base(datos) }); } catch (e) { romper(e); throw e; }

  const api = {
    voces: Object.keys(voces),
    /** Genera la voz frase a frase: { audio: Float32Array, texto, fonemas }. Salir del bucle cancela lo que falta. */
    async *leer(texto, { voz = Object.keys(voces)[0], velocidad = 1, enFonemas = false } = {}) {
      const lista = []; let acabado = false, fallo = null, avisar = () => {};
      const id = pedir({ tipo: 'leer', texto, voz: numero(voz), velocidad, enFonemas }, {
        trozo: v => { lista.push(v); avisar(); }, fin: () => { acabado = true; avisar(); }, error: e => { fallo = e; avisar(); },
      });
      try {
        for (;;) {
          if (lista.length) yield lista.shift();
          else if (fallo) throw fallo;
          else if (acabado) return;
          else await new Promise(r => { avisar = r; });
        }
      } finally { if (!acabado && !fallo) { abiertas.delete(id); w.postMessage({ tipo: 'cancelar', id }); } }
    },
    /** El texto entero en un Blob WAV. */
    async wav(texto, opciones) { const partes = []; for await (const t of api.leer(texto, opciones)) partes.push(t.audio); return aWav(partes); },
    /** Los fonemas que recibe el modelo, una línea por frase. Se pueden cambiar y leer con enFonemas: true. */
    fonemas: texto => tarea({ tipo: 'fonemas', texto }),
    /** Libera la memoria. Después no se puede usar. */
    cerrar() { romper(Error('La voz está cerrada')); },
  };
  return api;
}

/** Une trozos de audio en un WAV mono de 16 bits. */
export function aWav(partes) {
  const n = partes.reduce((a, p) => a + p.length, 0), b = new DataView(new ArrayBuffer(44 + n * 2));
  const texto = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  texto(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); texto(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, FRECUENCIA, true); b.setUint32(28, FRECUENCIA * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); texto(36, 'data'); b.setUint32(40, n * 2, true);
  let o = 44; for (const p of partes) for (const x of p) { b.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return new Blob([b], { type: 'audio/wav' });
}
