import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
// base './' so the build works from any folder, including GitHub Pages project sites.
export default defineConfig({ plugins: [preact()], base: './', build: { target: 'safari16', assetsInlineLimit: 0 } });
