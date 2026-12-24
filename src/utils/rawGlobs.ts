// Isolated lazy raw glob loaders so Vite includes projectExporter.ts itself inside the exported ZIP.
// This file's own source is injected explicitly via `?raw` inside projectExporter.ts.

export const srcModules = import.meta.glob<string>(
  '/src/**/*.{ts,tsx,js,jsx,css,html,svg}',
  { query: '?raw', import: 'default' }
);

export const rootConfigModules = import.meta.glob<string>(
  [
    '/index.html',
    '/package.json',
    '/vite.config.ts',
    '/vite.config.js',
    '/tsconfig.json',
    '/tsconfig.app.json',
    '/tsconfig.node.json',
    '/postcss.config.js',
    '/postcss.config.cjs',
    '/tailwind.config.js',
    '/tailwind.config.ts',
    '/README.md',
  ],
  { query: '?raw', import: 'default' }
);
