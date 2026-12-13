/**
 * Loads the real submit-ornament edge function outside Deno: captures the
 * handler it passes to Deno.serve and gives it an environment to read.
 * (vitest.config.ts maps its `npm:` import to the installed package.)
 */
type Handler = (req: Request) => Promise<Response>;

export async function loadEdgeFunction(environment: Record<string, string | undefined>): Promise<Handler> {
  let handler: Handler | undefined;
  (globalThis as { Deno?: unknown }).Deno = {
    env: { get: (name: string) => environment[name] },
    serve: (h: Handler) => void (handler = h),
  };
  const path = '../../supabase/functions/submit-ornament/index.ts';
  await import(/* @vite-ignore */ path);
  if (!handler) throw new Error('submit-ornament did not call Deno.serve');
  return handler;
}
