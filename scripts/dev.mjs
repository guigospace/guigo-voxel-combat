/** Serves the pages in `app/` and rebuilds them on every request: node scripts/dev.mjs [port] */
import { fileURLToPath } from 'node:url';
import { context } from 'esbuild';
const root = fileURLToPath(new URL('..', import.meta.url));
const ctx = await context({ absWorkingDir: root, entryPoints: { arena: 'app/arena/main.ts', lab: 'app/lab/main.ts' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', sourcemap: 'inline', outdir: 'app/dist', logLevel: 'warning' });
const { port } = await ctx.serve({ servedir: `${root}app`, port: Number(process.argv[2] ?? 5178), host: '127.0.0.1' });
console.log(`http://localhost:${port}/arena/  http://localhost:${port}/lab/`);
