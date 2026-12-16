import manifest from './package.json' with { type: 'json' }
import { defineConfig } from 'tsdown'

export default defineConfig([
  {
    entry: { index: 'src/index.ts', preset: 'src/host/preset.ts' },
    outDir: 'lib',
    format: 'esm',
    platform: 'node',
    target: 'es2024',
    clean: false,
    dts: false,
    deps: { neverBundle: [/^@deepseek-ai\//] },
    outputOptions: { entryFileNames: '[name].js' },
  },
  {
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    target: 'es2024',
    clean: false,
    dts: false,
    // The browser's module table answers react and every @deepseek-ai/* package
    // through the injected require; bundling a copy would create a second React.
    // dsh-util-workspace-path is INLINE_SAFE in the official client build (pure
    // functions, no shared identity), so it is bundled into this browser face.
    deps: { neverBundle: [/^@deepseek-ai\/(?!dsh-util-workspace-path)/, 'react', 'react/jsx-runtime', 'react-dom'] },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => {`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
      footer: 'return module.exports; } });',
    },
  },
])
