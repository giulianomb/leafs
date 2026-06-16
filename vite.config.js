import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      include: ['src'],
      exclude: ['src/tests/**'],
    })
  ],
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'LeafsPanel',
      fileName: (format) => `index.${format}.js`,
      formats: ['es', 'umd'],
    },
    rollupOptions: {
      // zero external dependencies — everything bundled
      external: [],
    },
  },
});
