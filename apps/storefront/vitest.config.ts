import path from 'node:path';

const here = (folder: string) => `${path.resolve(import.meta.dirname, folder)}/`;

export default {
  resolve: {
    alias: [
      { find: /^server-only$/, replacement: `${here('node_modules/server-only')}empty.js` },
      { find: /^@\/seed\//, replacement: here('content/empty') },
      { find: /^@\//, replacement: here('.') },
    ],
  },
  test: { name: 'storefront', exclude: ['tests/e2e/**', '**/node_modules/**'] },
};
