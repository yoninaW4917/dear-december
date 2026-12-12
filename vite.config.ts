import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages serves a project repository from /<repo>/, so production builds
 * default to that base path. Override with VITE_BASE_PATH=/ for a custom domain.
 */
function resolveBase(mode: string, env: Record<string, string>): string {
  if (mode === 'development') return '/';
  const raw = env.VITE_BASE_PATH || '/dear-december/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/** Replaces %SITE_URL% / %BASE% placeholders in index.html (social previews need absolute URLs). */
function htmlPlaceholders(siteUrl: string, base: string): Plugin {
  return {
    name: 'dear-december-html-placeholders',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_URL%', siteUrl).replaceAll('%BASE%', base);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const base = resolveBase(mode, env);
  const siteUrl = (env.VITE_SITE_URL || `https://yoninaw4917.github.io${base}`).replace(/\/?$/, '/');

  return {
    base,
    plugins: [react(), htmlPlaceholders(siteUrl, base)],
    build: {
      target: 'es2022',
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /node_modules[\\/]three[\\/]/ },
              { name: 'r3f', test: /node_modules[\\/](@react-three|postprocessing|three-stdlib|troika|camera-controls|maath|meshline)/ },
              { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            ],
          },
        },
      },
    },
    server: { port: 5173, host: true },
    preview: { port: 4173 },
  };
});
