import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { checkSupabaseConfig } from './src/config/supabaseConfig.ts';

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

/**
 * A production build must be able to reach its database. Without this check a
 * missing secret would quietly publish a site that can't save anything.
 */
function requireSupabase(env: Record<string, string>) {
  if (env.VITE_DEMO === 'true') {
    console.warn('\n  VITE_DEMO=true: building the sample tree. Nothing hung on it is saved.\n');
    return;
  }
  const config = checkSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  if (config.ok) return;
  throw new Error(
    [
      'Dear December can’t be built without its Supabase settings:',
      ...config.problems.map((p) => `  • ${p}`),
      '',
      'On GitHub: Settings → Secrets and variables → Actions → Repository secrets.',
      'On your computer: copy .env.example to .env.local and fill it in.',
      'To build the sample tree instead, set VITE_DEMO=true.',
    ].join('\n'),
  );
}

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (command === 'build' && !isPreview) requireSupabase(env);
  const base = resolveBase(mode, env);
  const siteUrl = (env.VITE_SITE_URL || `https://yoninawu.me${base}`).replace(/\/?$/, '/');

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
