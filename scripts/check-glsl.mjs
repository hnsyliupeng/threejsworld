/**
 * Offline GLSL sanity check.  The sandbox this app was built in has no GPU and
 * no browser, so every shader string in src/ is parsed here instead: the parser
 * catches the class of mistakes that would silently produce a black frame
 * (unbalanced braces, missing semicolons, malformed swizzles, stray tokens).
 *
 * It also verifies that each ShaderMaterial declares — somewhere — every
 * uniform its GLSL reads, which is the other classic silent failure.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from '@shaderfrog/glsl-parser'

const dirs = ['src/scene', 'src/audio', 'src/core', 'src/film']
const files = []
for (const d of dirs) {
  for (const f of readdirSync(d)) if (f.endsWith('.ts')) files.push(join(d, f))
}

const BUILTIN = new Set([
  'gl_Position', 'gl_PointSize', 'gl_FragColor', 'gl_PointCoord', 'gl_FrontFacing', 'gl_FragCoord',
  'modelMatrix', 'modelViewMatrix', 'projectionMatrix', 'viewMatrix', 'normalMatrix', 'cameraPosition',
  'isOrthographic', 'position', 'normal', 'uv', 'uv1', 'uv2',
])

let failures = 0
let shaderCount = 0
const missing = []
const stageErrors = []

for (const file of files) {
  const src = readFileSync(file, 'utf8')
  const re = /`([^`]*)`/g
  let m
  while ((m = re.exec(src))) {
    const raw = m[1]
    if (!/void\s+main\s*\(/.test(raw)) continue
    shaderCount++
    const glsl = raw.replace(/\$\{[^}]*\}/g, '7.0')
    try {
      parse(glsl)
    } catch (err) {
      failures++
      console.log(`\n✗ ${file}: ${err.message.split('\n')[0]}`)
      const around = String(err.location?.start?.line ?? '')
      console.log(`   line ~${around}`)
    }
    // per-stage declarations: GLSL compiles each stage on its own, so a uniform
    // used by the fragment shader must be declared there too (three.js only
    // injects the built-ins). This is the bug that silently blanks a pass.
    const declared = new Set()
    {
      const declRe = /\b(?:uniform|attribute|varying)\s+(?:(?:lowp|mediump|highp)\s+)?(?:\w+)\s+([A-Za-z_]\w*)/g
      let dm
      while ((dm = declRe.exec(glsl))) declared.add(dm[1])
    }
    const used = new Set()
    {
      const useRe = /\b([uav][A-Z][A-Za-z0-9_]*)\b/g
      let um
      while ((um = useRe.exec(glsl))) used.add(um[1])
    }
    for (const name of used) {
      if (declared.has(name) || BUILTIN.has(name)) continue
      stageErrors.push(`${file}: ${name} used but not declared in the same stage`)
    }

    // uniforms read by the shader
    const uni = [...glsl.matchAll(/uniform\s+\w+\s+(u\w+|t\w+)/g)].map((x) => x[1])
    for (const name of uni) {
      if (BUILTIN.has(name)) continue
      if (!new RegExp(`\\b${name}\\s*:`).test(src)) missing.push(`${file}: ${name}`)
    }
  }
}

if (stageErrors.length) {
  failures += stageErrors.length
  console.log('undeclared identifiers (per stage):')
  for (const e of [...new Set(stageErrors)]) console.log(`  ✗ ${e}`)
}

console.log(`\nparsed ${shaderCount} shader strings, ${failures} failures`)
if (missing.length) {
  console.log(`uniforms never supplied by a material definition:`)
  for (const m of [...new Set(missing)]) console.log(`  · ${m}`)
}
process.exit(failures > 0 ? 1 : 0)
