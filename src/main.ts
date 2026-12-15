import './style.css'
import { REVISION } from 'three'
import { Stage, type Quality, type StageTelemetry } from './scene/stage'
import { SHOTS, FILM_DURATION, BEATS, underwater } from './film/timeline'
import { Score } from './audio/score'
import { detectBackend } from './core/index'
import { whaleCallSample, whitewaterSample } from './core/audio'

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T

const el = {
  canvas: $<HTMLCanvasElement>('view'),
  loading: $('loading'),
  loadingText: $('loading-text'),
  hudIndex: $('hud-index'),
  hudShot: $('hud-shot'),
  hudShotZh: $('hud-shotzh'),
  hudTime: $('hud-time'),
  hudFps: $('hud-fps'),
  hudParticles: $('hud-particles'),
  hudTris: $('hud-tris'),
  hudCore: $('hud-core'),
  beats: $('beats'),
  beatLabel: $('beat-label'),
  play: $<HTMLButtonElement>('btn-play'),
  playIcon: $('play-icon'),
  scrub: $<HTMLInputElement>('scrub'),
  ticks: $('ticks'),
  loop: $<HTMLButtonElement>('btn-loop'),
  audio: $<HTMLButtonElement>('btn-audio'),
  free: $<HTMLButtonElement>('btn-free'),
  quality: $<HTMLSelectElement>('quality'),
  gallery: $('gallery-grid'),
  buildRows: $('build-rows'),
  coreBadge: $('core-badge'),
  coreBackend: $('core-backend'),
  sound: $<HTMLButtonElement>('btn-sound'),
  waveform: $<HTMLCanvasElement>('waveform'),
  threeVersion: $('three-version'),
}

el.threeVersion.textContent = `r${REVISION}`

const score = new Score()
let stage: Stage | null = null
let orbitControls: { enabled: boolean; update: () => void; target: { set: (x: number, y: number, z: number) => void } } | null = null
let lastTelemetry: StageTelemetry | null = null
let visible = true
let scrubbing = false

// ------------------------------------------------------------------ gallery --
function buildGallery(): HTMLDivElement[] {
  const imgs: HTMLDivElement[] = []
  SHOTS.forEach((shot, i) => {
    const card = document.createElement('article')
    card.className = 'card'
    card.tabIndex = 0
    card.setAttribute('role', 'button')
    card.setAttribute('aria-label', `跳到 ${shot.t.toFixed(1)} 秒：${shot.titleZh}`)
    card.innerHTML = `
      <div class="card-img">
        <img alt="${shot.captionZh}" />
        <span class="card-time mono">${shot.t.toFixed(1)} s</span>
      </div>
      <div class="card-body">
        <div class="card-title">${String(i + 1).padStart(2, '0')} · ${shot.title}<span>${shot.titleZh}</span></div>
        <p class="card-caption">${shot.captionZh}<br /><span class="dim">${shot.caption}</span></p>
      </div>`
    const jump = () => {
      if (!stage) return
      stage.seek(shot.t, true)
      stage.playing = true
      syncPlayButton()
    }
    card.addEventListener('click', jump)
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        jump()
      }
    })
    el.gallery.appendChild(card)
    imgs.push(card.querySelector('.card-img') as HTMLDivElement)
  })
  return imgs
}

async function bakeGallery(cards: HTMLDivElement[]): Promise<void> {
  if (!stage) return
  for (let i = 0; i < SHOTS.length; i++) {
    el.loadingText.textContent = `烘焙静帧 ${i + 1}/${SHOTS.length} · ${SHOTS[i].title}`
    await new Promise((r) => setTimeout(r, 16))
    const url = stage.capture(SHOTS[i].t)
    const img = cards[i].querySelector('img') as HTMLImageElement
    img.src = url
    img.classList.add('ready')
  }
}

// ---------------------------------------------------------------------- HUD --
function buildBeats(): void {
  BEATS.forEach((b) => {
    const d = document.createElement('i')
    d.className = 'beat'
    d.style.left = `${(b.t / FILM_DURATION) * 100}%`
    el.beats.appendChild(d)
  })
  SHOTS.forEach((s) => {
    const d = document.createElement('i')
    d.className = 'tick'
    d.style.left = `${(s.t / FILM_DURATION) * 100}%`
    el.ticks.appendChild(d)
  })
}

function updateHud(t: number): void {
  if (!stage) return
  const shot = stage.shot
  const idx = SHOTS.indexOf(shot) + 1
  el.hudIndex.textContent = String(idx).padStart(2, '0')
  el.hudShot.textContent = shot.title
  el.hudShotZh.textContent = shot.titleZh
  el.hudTime.textContent = `T ${t.toFixed(2).padStart(5, '0')}`
  if (!scrubbing) el.scrub.value = String(t)

  const beatEls = Array.from(el.beats.children) as HTMLElement[]
  let active = 0
  BEATS.forEach((b, i) => {
    const on = t + 0.001 >= b.t
    beatEls[i].classList.toggle('on', on)
    if (on) active = i
  })
  el.beatLabel.textContent = `${BEATS[active].label} · ${BEATS[active].labelZh}`
}

function updateTelemetry(tm: StageTelemetry): void {
  el.hudFps.textContent = tm.fps.toFixed(0)
  el.hudParticles.textContent = (tm.spray + tm.foam).toLocaleString('en-US')
  el.hudTris.textContent = `${(tm.triangles / 1000).toFixed(0)}k`
  const rowB = document.querySelector('[data-live="particles"]') as HTMLElement | null
  if (rowB) rowB.textContent = `${(tm.spray + tm.foam + tm.bubbles).toLocaleString('en-US')} 颗`
  const rowT = document.querySelector('[data-live="tris"]') as HTMLElement | null
  if (rowT) rowT.textContent = `${(tm.triangles / 1000).toFixed(0)}k 三角形 / 帧`
  const rowW = document.querySelector('[data-live="wall"]') as HTMLElement | null
  if (rowW) rowW.textContent = `主浪 ${tm.wallAmp.toFixed(1)} m`
  const rowWhale = document.querySelector('[data-live="whale"]') as HTMLElement | null
  if (rowWhale) rowWhale.textContent = `${tm.whaleVerts.toLocaleString('en-US')} 顶点 · 16 m`
  const rowG = document.querySelector('[data-live="waves"]') as HTMLElement | null
  if (rowG) rowG.textContent = `${tm.waveBands} 波 + 主浪 · ${tm.bubbles} 气泡`
  const rowS = document.querySelector('[data-live="sim"]') as HTMLElement | null
  if (rowS) {
    rowS.textContent = tm.sim
      ? `${tm.sim.grid}² 高度场 · 泡沫均值 ${tm.sim.foam.toFixed(2)} · 峰值 ${tm.sim.crest.toFixed(1)} m`
      : '解析 Gerstner（本机无 WebGPU）'
  }
  // the HUD tells the truth about which ocean is actually running
  if (tm.sim && el.hudCore.textContent !== null) {
    el.hudCore.textContent = `webgpu ${tm.sim.grid}²`
    el.hudCore.dataset.sim = 'on'
  }
}

// -------------------------------------------------------------------- build --
function buildTable(): void {
  const rows: [string, string, string][] = [
    ['GPU 海洋场', 'sim/oceanField.ts · WebGPU', '<span data-live="sim">—</span>'],
    ['海洋表面', 'water.ts · ocean.ts', '<span data-live="wall">—</span>'],
    ['白水 / 飞沫 / 气泡', 'spray.ts', '<span data-live="particles">—</span>'],
    ['程序化座头鲸', 'whale.ts', '<span data-live="whale">—</span>'],
    ['天空 / 雾 / 光', 'sky.ts', '解析散射 · 无 HDRI'],
    ['调色', 'post.ts', 'AgX 多项式 + bloom'],
    ['声音', 'audio.ts', '14 组 Minnaert 气泡'],
    ['导演 / 胶片时钟', 'timeline.ts', '9.8 s · 6 镜头 · 7.46 s 铰链'],
    ['渲染帧', 'three.js', '<span data-live="tris">—</span>'],
  ]
  rows.forEach(([a, b, c]) => {
    const tr = document.createElement('tr')
    tr.innerHTML = `<td>${a}</td><td><code>${b}</code></td><td>${c}</td>`
    el.buildRows.appendChild(tr)
  })
}

// ----------------------------------------------------------------- waveform --
function drawWaveform(): void {
  const canvas = el.waveform
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)

  const call = whaleCallSample(24000)
  const surf = whitewaterSample(1.0, 24000, 0x9e1)

  const draw = (data: Float32Array, color: string, alpha: number, scale: number) => {
    ctx.strokeStyle = color
    ctx.globalAlpha = alpha
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 0; x < w; x++) {
      const a = Math.floor((x / w) * data.length)
      const b = Math.floor(((x + 1) / w) * data.length)
      let lo = 1
      let hi = -1
      for (let i = a; i < b; i++) {
        const v = data[i] * scale
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
      const y0 = h * 0.5 - hi * h * 0.42
      const y1 = h * 0.5 - lo * h * 0.42
      ctx.moveTo(x + 0.5, y0)
      ctx.lineTo(x + 0.5, y1)
    }
    ctx.stroke()
  }

  draw(surf, '#3ad3b9', 0.35, 0.8)
  draw(call, '#e9c9a2', 0.9, 1.0)

  // baseline
  ctx.globalAlpha = 0.25
  ctx.strokeStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(0, h / 2)
  ctx.lineTo(w, h / 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

// ------------------------------------------------------------------- wiring --
function syncPlayButton(): void {
  if (!stage) return
  el.playIcon.textContent = stage.playing ? '❚❚' : '▶'
  el.play.setAttribute('aria-pressed', String(stage.playing))
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search)
  const forceTime = params.has('t') ? Number(params.get('t')) : null
  const skipBake = params.get('bake') === '0'

  buildBeats()
  buildTable()
  const cards = buildGallery()
  drawWaveform()

  const backend = await detectBackend()
  el.coreBackend.textContent = backend.label
  el.hudCore.textContent = backend.kind === 'rust-wasm' ? 'rust' : 'ts'
  el.coreBadge.textContent = backend.kind === 'rust-wasm' ? 'RUST CORE · WASM' : 'RUST CORE · TS MIRROR'
  el.coreBadge.title = backend.detail

  const q = (params.get('q') as Quality | null) ?? 'high'
  if (q !== 'high') el.quality.value = q
  try {
    stage = new Stage(el.canvas, q)
  } catch (err) {
    el.loadingText.textContent = '这台设备没能创建 WebGL2 上下文 · 无法播放'
    console.error(err)
    return
  }
  stage.resize()
  window.addEventListener('resize', () => stage?.resize())

  if (!skipBake) await bakeGallery(cards)
  else for (const c of cards) (c.querySelector('img') as HTMLImageElement).classList.add('ready')

  stage.seek(forceTime ?? 0, true)
  stage.playing = forceTime === null
  if (forceTime !== null) syncPlayButton()
  syncPlayButton()
  el.loading.classList.add('hidden')

  // render loop
  let last = performance.now()
  let hudAt = 0
  const frame = (now: number): void => {
    requestAnimationFrame(frame)
    const dt = (now - last) / 1000
    last = now
    if (!stage) return
    if (!visible) return
    const t = stage.step(dt)
    if (orbitControls?.enabled) orbitControls.update()
    stage.render()
    if (now - hudAt > 110) {
      hudAt = now
      updateHud(t)
      lastTelemetry = stage.telemetry()
      updateTelemetry(lastTelemetry)
    }
    score.update(t, underwater(t), 1)
  }
  requestAnimationFrame(frame)

  // pause rendering while the stage is off-screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting
      },
      { threshold: 0.02 },
    ).observe(el.canvas)
  }

  el.play.addEventListener('click', () => {
    if (!stage) return
    stage.playing = !stage.playing
    if (stage.playing && stage.filmTime >= FILM_DURATION - 0.01) stage.seek(0, true)
    syncPlayButton()
  })

  el.scrub.addEventListener('pointerdown', () => {
    scrubbing = true
  })
  window.addEventListener('pointerup', () => {
    scrubbing = false
  })
  el.scrub.addEventListener('input', () => {
    if (!stage) return
    stage.seek(Number(el.scrub.value), true, 0.4)
    stage.playing = false
    syncPlayButton()
    updateHud(stage.filmTime)
  })

  el.loop.addEventListener('click', () => {
    if (!stage) return
    stage.loop = !stage.loop
    el.loop.setAttribute('aria-pressed', String(stage.loop))
  })

  el.quality.addEventListener('change', () => {
    stage?.setQuality(el.quality.value as Quality)
  })

  el.audio.addEventListener('click', async () => {
    if (score.enabled) {
      score.disable()
      el.audio.textContent = '声音 off'
      el.audio.setAttribute('aria-pressed', 'false')
      el.sound.textContent = '开启声音 · 需要一次点击'
    } else {
      await score.enable()
      el.audio.textContent = '声音 on'
      el.audio.setAttribute('aria-pressed', 'true')
      el.sound.textContent = '声音已开启 · 与胶片同步'
    }
  })

  el.sound.addEventListener('click', async () => {
    await score.enable()
    el.audio.textContent = '声音 on'
    el.audio.setAttribute('aria-pressed', 'true')
    el.sound.textContent = '声音已开启 · 与胶片同步'
  })

  el.free.addEventListener('click', async () => {
    if (!stage) return
    if (!orbitControls) {
      const mod = await import('three/addons/controls/OrbitControls.js')
      const controls = new mod.OrbitControls(stage.camera, el.canvas)
      controls.enableDamping = true
      controls.dampingFactor = 0.08
      controls.minDistance = 6
      controls.maxDistance = 160
      controls.target.set(-6, 3, 0)
      orbitControls = controls as unknown as typeof orbitControls
    }
    if (!orbitControls) return
    orbitControls.enabled = !orbitControls.enabled
    stage.freeLook = orbitControls.enabled
    el.free.setAttribute('aria-pressed', String(orbitControls.enabled))
  })

  window.addEventListener('keydown', (e) => {
    if (!stage) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (e.code === 'Space') {
      e.preventDefault()
      stage.playing = !stage.playing
      syncPlayButton()
    } else if (e.code === 'ArrowRight') {
      stage.seek(stage.filmTime + 0.25, true)
    } else if (e.code === 'ArrowLeft') {
      stage.seek(stage.filmTime - 0.25, true)
    } else if (/^Digit[1-9]$/.test(e.code)) {
      const i = Number(e.code.slice(5)) - 1
      if (SHOTS[i]) stage.seek(SHOTS[i].t, true)
    }
  })
}

boot()
