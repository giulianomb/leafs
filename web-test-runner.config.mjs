import { playwrightLauncher } from '@web/test-runner-playwright';
import { transform } from 'esbuild';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

export default {
  files: 'test/**/*.test.ts',
  nodeResolve: true,
  mimeTypes: {
    '**/*.ts': 'js',
  },
  plugins: [
    {
      name: 'leafs-typescript-transform',
      async transform(context) {
        if (!context.path.endsWith('.ts')) return undefined;

        const result = await transform(context.body, {
          loader: 'ts',
          format: 'esm',
          sourcemap: 'inline',
          target: 'es2020',
        });

        return result.code;
      },
    },
  ],
  browsers: [
    playwrightLauncher({
      product: 'chromium',
      launchOptions: {
        executablePath: chromePath,
      },
    }),
  ],
};
