import { defineConfig, type Plugin } from 'vite';

const CG_SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

/** CrazyGames build: loads the SDK and the shared bridge before the game module. */
function crazyGamesHtml(): Plugin {
  return {
    name: 'crazygames-html',
    transformIndexHtml(html) {
      return html
        .replace('<html lang="zh-Hant">', '<html lang="en">')
        .replace(/<title>[^<]*<\/title>/, '<title>Boundless Atlas</title>')
        .replace('</head>', `    <script src="${CG_SDK}"></script>\n    <script src="./cg-bridge.js"></script>\n  </head>`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const crazy = mode === 'crazygames';
  return {
    base: crazy ? './' : '/',
    publicDir: crazy ? 'crazygames/shared' : 'public',
    define: { __CRAZYGAMES__: JSON.stringify(crazy) },
    plugins: crazy ? [crazyGamesHtml()] : [],
    build: {
      target: 'es2022',
      assetsInlineLimit: 0,
      sourcemap: false,
      outDir: crazy ? 'dist-crazygames' : 'dist',
    },
    server: { port: 4519, strictPort: true },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
