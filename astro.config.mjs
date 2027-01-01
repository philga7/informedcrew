import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://informedcrew.com',
  output: 'static',
  outDir: './dist',
  // Keep fonts and images as files. An embedded one would get past the build output checks.
  vite: { build: { assetsInlineLimit: 0 } },
});
