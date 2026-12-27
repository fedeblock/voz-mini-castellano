# voz-mini-castellano

[![Demo](https://img.shields.io/badge/demo-pru%C3%A9balo-e2231a)](https://fedeblock.github.io/voz-en-castellano/)
[![Modelo en Hugging Face](https://img.shields.io/badge/%F0%9F%A4%97%20modelo-4%2C6%20MB-ffd21e)](https://huggingface.co/FedeBlock/voz-mini-castellano)
[![Licencia del código: Apache 2.0](https://img.shields.io/badge/c%C3%B3digo-Apache%202.0-111111)](LICENSE)
[![Licencia del modelo: CC BY-NC 4.0](https://img.shields.io/badge/modelo-CC%20BY--NC%204.0-767676)](https://creativecommons.org/licenses/by-nc/4.0/deed.es)
[![Dependencias: ninguna](https://img.shields.io/badge/dependencias-ninguna-111111)](package.json)

Motor de voz sintética en castellano para el navegador. Convierte texto en audio en el propio dispositivo: no necesita servidor y el texto no sale de él.

- **Pequeño.** La primera vez descarga unos 8,6 MB, contando el modelo.
- **Rápido.** Usa un solo hilo del procesador, sin tarjeta gráfica, y en Chrome sintetiza varias veces más rápido que en tiempo real.
- **Sin dependencias.** Son módulos de JavaScript que se copian y se usan, sin compilar nada.

Puedes probarlo en [esta página](https://fedeblock.github.io/voz-en-castellano/), que también explica cómo se hizo el modelo.

> **El motor es libre, el modelo no del todo.** El código de este repositorio es Apache 2.0. El modelo con las voces Alicia y Borja se descarga aparte, de [Hugging Face](https://huggingface.co/FedeBlock/voz-mini-castellano), y es CC BY-NC 4.0: **solo para uso no comercial**.

## Empezar

```js
import { crearVoz } from './voz-mini-castellano/src/index.js';

const voz = await crearVoz();
const blob = await voz.wav('¡Hola! Son las 9:30.', { voz: 'alicia' });
new Audio(URL.createObjectURL(blob)).play();
```

Para ver el [ejemplo mínimo](ejemplo/index.html), ejecuta `python3 -m http.server 8000` en esta carpeta y abre http://localhost:8000/ejemplo/. Abrir el archivo con doble clic no funciona, porque el navegador bloquea los módulos.

Copia `src/` y `datos/` juntas en tu web, dentro del mismo dominio que la página. Los navegadores no dejan abrir un worker desde otro dominio.

## Uso

### `crearVoz(opciones)`

Descarga las piezas y prepara el modelo en un worker, para no bloquear la página.

| Opción | Por defecto | |
|---|---|---|
| `modelo` | el de Hugging Face | Dirección del archivo `.onnx`, también comprimido en `.gz`. |
| `voces` | `{ alicia: 0, borja: 1 }` | Nombre de cada voz y su número en el modelo. |
| `datos` | la carpeta `datos/` | Por si la guardas en otro sitio. |
| `alAvanzar` | | Función que recibe `{ bytes, total }` durante la descarga. `total` es 0 mientras no se conoce. |

### `voz.leer(texto, opciones)`

Genera el audio frase a frase, para que la primera suene mientras se preparan las demás. Si sales del bucle, se cancela el resto.

```js
for await (const { audio, texto, fonemas } of voz.leer(articulo, { voz: 'borja', velocidad: 1.1 })) {
  // audio: Float32Array, mono, 24.000 muestras por segundo
}
```

| Opción | Por defecto | |
|---|---|---|
| `voz` | la primera | Nombre o número. |
| `velocidad` | `1` | Más de 1 es más rápido. |
| `enFonemas` | `false` | El texto ya viene en fonemas, una frase por línea. |

### Lo demás

- `voz.wav(texto, opciones)` devuelve el audio entero en un `Blob` WAV.
- `voz.fonemas(texto)` devuelve los fonemas que recibe el modelo. Sirve para corregir cómo se dice un nombre o una marca: cámbialos y léelos con `enFonemas: true`.
- `voz.cerrar()` libera la memoria.
- `aWav(partes)`, `FRECUENCIA` y `MODELO` también se exportan.

## Otros modelos

El motor acepta cualquier modelo con las mismas entradas y salidas que [Paradee 1.3](https://huggingface.co/sahilmahendrakar/Paradee-8M-v1.3). El original es Apache 2.0, así que es la opción si necesitas uso comercial. Tiene una voz en español, distinta de las de aquí:

```js
const voz = await crearVoz({ modelo: 'paradee_int8.onnx', voces: { alex: 7 } });
```

## Cómo funciona

1. `normalizador/` escribe en palabras los números, las fechas, las monedas y las siglas.
2. `src/fonemas.js` pasa el texto a fonemas, con sus acentos.
3. El modelo convierte los fonemas de cada frase en audio.

`src/trabajador.js` hace los tres pasos en un worker y `src/index.js` es lo que usa la página.

## Límites

- Solo castellano. Los nombres extranjeros y las palabras raras pueden sonar mal.
- Lee cada frase por separado, sin una entonación común para todo el texto.
- Probado en Chrome. Hace falta un navegador con workers de tipo módulo y `DecompressionStream`.

## Desarrollo

Las pruebas se ejecutan en el navegador, en http://localhost:8000/prueba/. Con `?modelo=../mi-modelo.onnx`, tanto las pruebas como el ejemplo usan una copia local del modelo.

El normalizador está en Rust: `cargo test` lo prueba y `normalizador/compilar.sh` lo compila.

## Licencia y créditos

El código es [Apache 2.0](LICENSE). Se apoya en [Paradee](https://github.com/sahilmahendrakar/paradee), de Sahil Mahendrakar (Apache 2.0), en [ptts](https://github.com/gradium-ai/xn-ptts), de Gradium (MIT o Apache 2.0), y en [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), de Microsoft (MIT). El detalle está en [NOTICE](NOTICE).

Es un proyecto independiente: ni Gradium ni los demás autores participan en él ni lo respaldan. Las voces son sintéticas. No las uses para hacerte pasar por alguien ni para engañar sobre quién habla.
