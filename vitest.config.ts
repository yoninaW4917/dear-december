import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // The edge function imports supabase-js the way Deno does.
    alias: [{ find: /^npm:(@supabase\/supabase-js)@.*$/, replacement: '$1' }],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    env: {
      // Keep a developer's .env.local away from the tests.
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
      VITE_SITE_URL: 'https://yoninawu.me/dear-december/',
    },
  },
});
