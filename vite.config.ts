import { defineConfig } from 'vitest/config';

// GitHub Pages serve o site em /<nome-do-repo>/.
// O workflow passa BASE_PATH; em dev/local fica '/'.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  build: {
    target: 'es2022',
    cssMinify: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
