/**
 * Bundle a TypeScript script for Node and run it.
 *   node scripts/run-node-bundle.mjs scripts/selftest.ts
 * Keeps `node` runs dependency-free while the sources stay TypeScript.
 */
import { build } from 'esbuild'
import { basename } from 'node:path'

const entry = process.argv[2]
if (!entry) {
  console.error('usage: node scripts/run-node-bundle.mjs <file.ts>')
  process.exit(1)
}

const out = `/tmp/seareel-${basename(entry, '.ts')}.mjs`
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  outfile: out,
  logLevel: 'warning',
})

await import(`${out}?t=${Date.now()}`)
