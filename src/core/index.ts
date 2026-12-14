/**
 * The core bridge: prefer the Rust/WASM simulation core when it has been built,
 * otherwise run the TypeScript mirror of the same kernels.  Both implement the
 * same functions with the same constants; `scripts/gen-golden.mjs` writes
 * golden vectors from the TypeScript side that the Rust unit tests assert.
 */

export interface CoreBackend {
  kind: 'rust-wasm' | 'ts-mirror'
  label: string
  detail: string
}

export async function detectBackend(): Promise<CoreBackend> {
  try {
    const url = new URL('wasm/seareel_core.js', document.baseURI).href
    const mod = (await import(/* @vite-ignore */ url)) as { default?: () => Promise<void> | void }
    if (typeof mod.default === 'function') await mod.default()
    return {
      kind: 'rust-wasm',
      label: 'rust + wasm',
      detail: 'crates/seareel-core · wasm-bindgen',
    }
  } catch {
    return {
      kind: 'ts-mirror',
      label: 'ts mirror',
      detail: 'crates/seareel-core 的逐函数 TypeScript 镜像（未检测到 wasm 产物）',
    }
  }
}
