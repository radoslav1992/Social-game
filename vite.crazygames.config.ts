import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

/** The game's own page, without what belongs to the website, and with CrazyGames' SDK ahead of the game. */
const page: Plugin = {
  name: 'crazygames-page',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      const cut = (from: RegExp, to = ''): void => {
        if (!html.match(from)) throw new Error(`${from} is gone from index.html: update vite.crazygames.config.ts`);
        html = html.replace(from, to);
      };
      cut(/<meta name="description"[\s\S]*?(?=<title>)/); // search, sharing and home screen
      cut(/<title>.*?<\/title>/, '<title>Toybox Bastion</title>\n    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>');
      cut(/<noscript>[\s\S]*?<\/noscript>/, '<noscript>Toybox Bastion needs JavaScript.</noscript>');
      return html;
    },
  },
};

/** That version is in English only, so the other words and their letters stay out of the download. */
const english: Plugin = {
  name: 'english-only',
  load: (id) => (/\/i18n\/bg\.(ts|css)$/.test(id) ? 'export default {}' : null),
};

// Everything goes into one folder that works from any address, which is what CrazyGames asks for.
export default defineConfig({
  mode: 'crazygames',
  base: './',
  publicDir: false,
  plugins: [page, english, tailwindcss()],
  build: { outDir: 'dist-crazygames', target: 'es2022', chunkSizeWarningLimit: 900 },
});
