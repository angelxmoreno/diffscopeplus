#!/usr/bin/env bun
/**
 * Build script — compiles src/index.ts into a single self-contained binary
 * at ./dist/diffscopeplus. The Bun runtime is embedded, so the resulting
 * binary runs on machines without Bun installed.
 *
 * Usage: bun run build
 */
import { existsSync } from 'node:fs';

const OUT = './dist/diffscopeplus';

const proc = Bun.spawn(['bun', 'build', '--compile', '--target=bun', '--outfile', OUT, 'src/index.ts'], {
    stdio: ['inherit', 'inherit', 'inherit'],
});

await proc.exited;
if (proc.exitCode !== 0) {
    console.error(`build failed: bun build exited with code ${proc.exitCode}`);
    process.exit(proc.exitCode);
}
if (!existsSync(OUT)) {
    console.error(`build failed: ${OUT} was not produced`);
    process.exit(1);
}
console.log(`built ${OUT}`);
