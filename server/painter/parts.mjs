/** Every file the painter is made of, for deploy.mjs, dev.mjs and the tests. */
import fs from 'node:fs';

const here = new URL('.', import.meta.url);
const from = (pkg, file) =>
  fs.readFileSync(new URL(`../node_modules/${pkg}/${file}`, import.meta.url));

const FONTS = [
  ['archivo-narrow', '700Bold/ArchivoNarrow_700Bold.ttf'],
  // Greek, Cyrillic, Hebrew and Vietnamese too
  ['open-sans', '700Bold/OpenSans_700Bold.ttf'],
];

export const PAINTER = 'builds-maker-painter';
export const FLAGS = { compatibilityDate: '2026-01-01', compatibilityFlags: ['nodejs_compat'] };

/** type: 'js', 'wasm' or 'data' */
export function painterParts() {
  const js = (name, contents) => ({ name, type: 'js', contents: String(contents) });
  return [
    js('painter.js', fs.readFileSync(new URL('painter.js', here))),
    js('design.js', fs.readFileSync(new URL('design.js', here))),
    js('resvg.js', from('@resvg/resvg-wasm', 'index.mjs')),
    // An older kind of module. Wrap it so the others can import it.
    js(
      'jpeg.js',
      `const module = { exports: {} };\n${from('jpeg-js', 'lib/encoder.js')}\nexport default { encode: module.exports };`,
    ),
    js(
      'fonts.js',
      `${FONTS.map((_, i) => `import f${i} from './f${i}.ttf';`).join('\n')}\nexport default [${FONTS.map((_, i) => `f${i}`).join(', ')}];`,
    ),
    { name: 'resvg.wasm', type: 'wasm', contents: from('@resvg/resvg-wasm', 'index_bg.wasm') },
    ...FONTS.map(([pkg, file], i) => ({
      name: `f${i}.ttf`,
      type: 'data',
      contents: from(`@expo-google-fonts/${pkg}`, file),
    })),
  ];
}

/** The painter as a worker for Miniflare. */
export const localPainter = (bindings) => ({
  name: PAINTER,
  ...FLAGS,
  modules: painterParts().map((p) => ({
    path: p.name,
    contents: p.contents,
    type: { js: 'ESModule', wasm: 'CompiledWasm', data: 'Data' }[p.type],
  })),
  durableObjects: { PAINTER: { className: 'Painter', useSQLite: true } },
  bindings,
});
