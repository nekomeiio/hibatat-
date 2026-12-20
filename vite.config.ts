import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The game's art and music live in /public and are referenced from code as '/games/…', '/ibas/…' and so on.
 * On GitHub Pages the site sits under /hibatat-/, so production builds prefix those paths with the base.
 */
function publicPaths(base: string): Plugin {
  const re = /(['"`(])\/(games|ibas|menu|music|sfx|end|trees|oops\.gif)(?=[/'"`?)])/g;
  return {
    name: 'public-paths',
    apply: 'build',
    transform(code, id) {
      if (!/\.(tsx?|css)$/.test(id) || id.includes('node_modules')) return null;
      return re.test(code) ? code.replace(re, `$1${base}$2`) : null;
    },
  };
}

export default defineConfig(({ command }) => {
  const base = command === 'build' ? '/hibatat-/' : '/';
  return { base, plugins: [react(), publicPaths(base)] };
});
