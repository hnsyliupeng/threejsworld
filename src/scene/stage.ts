/**
 * Stage — the film set.  Owns the renderer, the sea, the whale, the whitewater,
 * the school, the grade, and the director that turns film time into a camera.
 */

import * as THREE from 'three'
import { OceanCore } from '../core/ocean'
import { SprayCore } from '../core/spray'
import { buildWhale } from '../core/whale'
import * as TL from '../film/timeline'
import { Water } from './water'
import { Sky } from './sky'
import { WhaleRig } from './whale'
import { FishSchool } from './fish'
import { Motes, SprayView } from './particles'
import { OceanField } from '../sim/oceanField'
import { Grade } from './post'
import { makeFoamTexture, makeSkinTextures, makeSpriteTexture } from './textures'
import { ramp } from '../film/curve'

export type Quality = 'low' | 'medium' | 'high'

const QUALITY_PARTICLES: Record<Quality, number> = { low: 14000, medium: 34000, high: 62000 }
const QUALITY_RATIO: Record<Quality, number> = { low: 1.0, medium: 1.35, high: 1.75 }

export interface StageTelemetry {
  fps: number
  frameMs: number
  particles: number
  spray: number
  foam: number
  bubbles: number
  triangles: number
  drawCalls: number
  whaleVerts: number
  waveBands: number
  wallAmp: number
  simSeconds: number
  /** GPU ocean, when this machine has WebGPU */
  sim: {
    grid: number
    size: number
    updates: number
    substeps: number
    foam: number
    crest: number
  } | null
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly ocean = new OceanCore()
  readonly spray: SprayCore
  readonly whale: WhaleRig
  private readonly water: Water
  private readonly sky: Sky
  private readonly fish: FishSchool
  private readonly sprayView: SprayView
  private readonly motes: Motes
  private readonly grade: Grade
  private readonly sun: THREE.DirectionalLight
  private readonly hemi: THREE.HemisphereLight
  private readonly fill: THREE.DirectionalLight
  private readonly rim: THREE.DirectionalLight
  private readonly sunDir = new THREE.Vector3(1, 0.045, -0.16).normalize()
  private readonly sunColor = new THREE.Color(1.0, 0.84, 0.62)
  private readonly eyeWorld = new THREE.Vector3()
  private sim: OceanField | null = null
  private simHarvesting = false
  private simTick = 0
  private disposed = false
  private readonly simLastWhaleY = { y: Number.NaN }
  private readonly lookTarget = new THREE.Vector3()
  private fog: THREE.FogExp2
  private readonly baseAmp: number[]
  private lastRenderAt = 0

  quality: Quality
  filmTime = 0
  playing = true
  loop = true
  rate = 1
  /** when true the camera is handed to OrbitControls and the director stands down */
  freeLook = false
  /** raised while the gallery is being baked so the film clock does not move */
  baking = false
  private lastFilmTime = 0
  private crestAcc = 0
  private wakeAcc = 0
  private aerationAcc = 0
  private lastWhaleY = 0
  private breached = false
  private exposureNow = 1
  private fpsAvg = 60
  private frameMsAvg = 16
  whaleVerts = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality = 'high') {
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_RATIO[quality]))
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x0a1416, 1)
    this.renderer.info.autoReset = false

    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 6000)
    this.camera.position.set(-52, 2.8, 10)

    this.baseAmp = this.ocean.waves.map((w) => w.amp)
    this.fog = new THREE.FogExp2(0xb9ac96, 0.0032)
    this.scene.fog = this.fog

    // ---- lights: one low sun, sky bounce, and the sea's own emerald fill --
    this.sun = new THREE.DirectionalLight(this.sunColor, 1.55)
    this.sun.position.copy(this.sunDir).multiplyScalar(300)
    this.scene.add(this.sun, this.sun.target)

    this.hemi = new THREE.HemisphereLight(0xa8c0c8, 0x0d3a36, 0.95)
    this.scene.add(this.hemi)

    this.fill = new THREE.DirectionalLight(0x8fb6ad, 0.55)
    this.fill.position.set(-40, -60, 20)
    this.scene.add(this.fill)

    this.rim = new THREE.DirectionalLight(0xffd9a8, 0.9)
    this.rim.position.set(60, 8, -30)
    this.scene.add(this.rim)

    // ---- procedural everywhere ------------------------------------------
    const foam = makeFoamTexture()
    const skin = makeSkinTextures()
    const sprite = makeSpriteTexture()

    this.sky = new Sky()
    this.scene.add(this.sky.mesh)

    this.water = new Water(this.ocean, foam)
    this.scene.add(this.water.mesh, this.water.far)

    this.whale = new WhaleRig(skin)
    this.scene.add(this.whale.group)
    this.whaleVerts = buildWhale().body.positions.length / 3

    this.fish = new FishSchool(1800)
    this.scene.add(this.fish.mesh)

    this.spray = new SprayCore(QUALITY_PARTICLES[quality], 0x51a7)
    this.sprayView = new SprayView(this.spray, sprite, QUALITY_PARTICLES[quality])
    this.scene.add(this.sprayView.points)

    this.motes = new Motes(1600, sprite)
    this.scene.add(this.motes.points)

    this.grade = new Grade(this.renderer, this.scene, this.camera, 1280, 720)
    this.resize()

    // The GPU ocean comes up asynchronously; until it does (and forever on
    // machines without WebGPU) the analytic wave carries the shot.
    if (typeof location === 'undefined' || new URLSearchParams(location.search).get('sim') !== '0')
      void OceanField.create(this.renderer).then((sim) => {
        if (!sim || this.disposed) return
        this.sim = sim
        this.water.setSim(sim)
        console.info(`[ocean] WebGPU field up: ${sim.stats.grid}² over ${sim.stats.size} m`)
      })

    Object.assign(this.debug, {
      water: this.water,
      sky: this.sky,
      fish: this.fish,
      sprayView: this.sprayView,
      motes: this.motes,
      grade: this.grade,
      sun: this.sun,
      whale: this.whale,
      getSim: () => this.sim,
      setTime: (t: number) => this.seek(t, true),
      render: () => this.render(),
      rawRender: () => {
        this.renderer.setRenderTarget(null)
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping
        this.renderer.toneMappingExposure = 1.0
        this.renderer.render(this.scene, this.camera)
        this.renderer.toneMapping = THREE.NoToneMapping
      },
      sunDir: this.sunDir,
    })
    ;(window as unknown as Record<string, unknown>).__sea = this

    this.applyFilm(0, 0, false)
  }

  resize(): void {
    const el = this.renderer.domElement
    const w = el.clientWidth || 1280
    const h = el.clientHeight || 720
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    this.grade.setSize(w, h, this.renderer.getPixelRatio())
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return
    this.quality = q
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY_RATIO[q]))
    this.resize()
  }

  seek(T: number, warm = true, warmSeconds = 1.1): void {
    this.filmTime = Math.max(0, Math.min(TL.FILM_DURATION, T))
    if (warm) {
      this.spray.clear()
      this.crestAcc = 0
      this.wakeAcc = 0
      this.aerationAcc = 0
      this.breached = false
      const dt = 1 / 30
      for (let t = Math.max(0, this.filmTime - warmSeconds); t < this.filmTime; t += dt) {
        this.applyFilm(t, dt, true)
      }
    }
    this.applyFilm(this.filmTime, 0, false)
    this.lastFilmTime = this.filmTime
  }

  /** one animation step; returns the film time that was rendered */
  step(dtRaw: number): number {
    const dt = Math.min(dtRaw, 0.1)
    if (this.playing && !this.baking) {
      this.filmTime += dt * this.rate
      if (this.filmTime >= TL.FILM_DURATION) {
        if (this.loop) {
          this.filmTime -= TL.FILM_DURATION
          this.spray.clear()
          this.breached = false
        } else {
          this.filmTime = TL.FILM_DURATION
          this.playing = false
        }
      }
    }
    const frameDt = Math.max(1 / 120, Math.min(0.1, this.filmTime - this.lastFilmTime + 1e-6))
    this.applyFilm(this.filmTime, this.filmTime < this.lastFilmTime ? 1 / 60 : frameDt, true)
    this.lastFilmTime = this.filmTime
    return this.filmTime
  }

  /** the director: film time -> wave, whale, lens, light, grade, particles */
  private applyFilm(T: number, dt: number, emit: boolean): void {
    const sim = TL.simTime(T)
    this.ocean.wallAmp = TL.wallAmp(T)
    this.ocean.wallLip = TL.wallLip(T)
    const calm = TL.seaCalm(T)
    for (let i = 0; i < this.ocean.waves.length; i++) {
      this.ocean.waves[i].amp = this.baseAmp[i] * calm
    }

    const uw = TL.underwater(T)
    const clarity = TL.clarity(T)
    const exposure = Math.pow(2, TL.exposure(T))
    this.exposureNow = exposure

    // ---- lens -----------------------------------------------------------
    const pose = TL.cameraPose(T)
    const eye = new THREE.Vector3(pose.eye[0], pose.eye[1], pose.eye[2])
    const at = new THREE.Vector3(pose.at[0], pose.at[1], pose.at[2])

    // ---- whale ----------------------------------------------------------
    const wp = TL.whalePos(T)
    const whalePos = new THREE.Vector3(wp[0], wp[1], wp[2])
    this.whale.group.position.copy(whalePos)
    this.whale.group.quaternion.setFromEuler(
      new THREE.Euler(TL.whaleRoll(T), TL.whaleYaw(T), TL.whalePitch(T), 'YZX'),
    )
    this.whale.group.updateMatrixWorld(true)
    this.whale.eyeWorld(this.eyeWorld)

    // in the last movement the lens finds the eye and the eye finds the lens
    const eyeBlend = ramp(T, 8.55, 9.4)
    if (eyeBlend > 0) {
      at.lerp(this.eyeWorld, eyeBlend)
      eye.lerp(this.eyeWorld.clone().add(new THREE.Vector3(-1.75, 0.18, -2.05)), eyeBlend * 0.72)
    }

    // keep the lens out of the water until the lip knocks it under
    if (uw < 0.15) {
      const surface = this.surfaceHeight(eye.x, eye.z, sim)
      if (eye.y < surface + 0.45) eye.y = surface + 0.45
    }

    this.lookTarget.copy(at)
    if (!this.freeLook) {
      this.camera.position.copy(eye)
      this.camera.lookAt(this.lookTarget)
      const fov = pose.fov * (1 + 0.02 * ramp(T, 7.4, 7.6) * (1 - ramp(T, 7.9, 8.4)))
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }

    const lookDir = new THREE.Vector3().subVectors(this.camera.position, this.eyeWorld).normalize()
    this.whale.update({
      position: whalePos,
      yaw: TL.whaleYaw(T),
      pitch: TL.whalePitch(T),
      roll: TL.whaleRoll(T),
      time: sim,
      effort: ramp(T, 2.0, 3.0) * (1 - ramp(T, 7.0, 8.2)) + 0.35,
      gaze: TL.gaze(T),
      lookDir,
    })
    this.whale.group.updateMatrixWorld(true)

    // ---- GPU ocean -------------------------------------------------------
    this.stepSim(T, dt, whalePos, sim)

    // ---- sea, sky, fog --------------------------------------------------
    const above = 1 - uw
    const fogColor = new THREE.Color().lerpColors(
      new THREE.Color(0.134, 0.120, 0.089),
      new THREE.Color(0.008, 0.026, 0.027),
      uw,
    )
    this.fog.color.copy(fogColor)
    this.fog.density = (0.0032 * above + (0.052 - 0.028 * clarity) * uw) * 1.0

    const sunStrength = 0.55 + 0.45 * above
    this.water.update({
      time: sim,
      wallAmp: this.ocean.wallAmp,
      wallLip: this.ocean.wallLip,
      underwater: uw,
      clarity,
      sunDir: this.sunDir,
      sunStrength,
      sunColor: this.sunColor,
      fogColor,
      fogDensity: this.fog.density,
      exposure: 1,
      foamAmount: 1,
      calm,
    })
    this.sky.update({ sunDir: this.sunDir, sunStrength, underwater: uw, exposure: 1, time: sim })

    this.sun.position.copy(this.sunDir).multiplyScalar(280)
    this.sun.intensity = 1.55 * (0.5 + 0.5 * above)
    this.hemi.intensity = 0.95 * (0.35 + 0.65 * above) + 0.22 * uw
    this.hemi.color.setRGB(0.62 + 0.1 * uw, 0.71, 0.75 - 0.1 * uw)
    this.hemi.groundColor.setRGB(0.05, 0.23, 0.22)
    this.fill.intensity = 0.55
    this.rim.intensity = 0.9 * above

    // the school lives inside the wall: it rides the crest, and is gone once
    // the wave has landed
    this.fish.update(sim, (1 - ramp(T, 5.8, 6.8)) * Math.min(1, Math.max(0, (this.ocean.wallAmp - 2) / 5)))
    this.motes.update(sim, uw, this.pixelScale())
    this.motes.center(eye.x, eye.y, eye.z)

    // ---- whitewater -----------------------------------------------------
    if (emit && dt > 0) {
      const simDt = Math.max(0, TL.simTime(T + dt) - sim) || dt
      const breakFactor =
        (this.ocean.breakFactor(0, 0, sim) + this.ocean.breakFactor(0, -18, sim) + this.ocean.breakFactor(0, 18, sim)) / 3
      const rates = TL.sprayRate(T, breakFactor)
      this.crestAcc += rates.crest * simDt
      this.wakeAcc += rates.wake * simDt
      this.aerationAcc += rates.aeration * simDt

      const nCrest = Math.floor(this.crestAcc)
      if (nCrest > 0) {
        this.crestAcc -= nCrest
        this.spray.emitCrest(this.ocean, sim, Math.min(nCrest, 2400))
      }
      const nWake = Math.floor(this.wakeAcc)
      if (nWake > 0) {
        this.wakeAcc -= nWake
        const prevY = this.lastWhaleY
        const dy = whalePos.y - prevY
        this.spray.emitWake(whalePos.x, whalePos.y, whalePos.z, 0, dy, 0, Math.min(nWake, 900))
      }
      const nAir = Math.floor(this.aerationAcc)
      if (nAir > 0) {
        this.aerationAcc -= nAir
        this.spray.emitAeration(-4, -2, 16, Math.min(1.4, nAir / 900))
      }
      // the moment the animal breaks the surface throws a sheet of water
      const surface = this.surfaceHeight(whalePos.x, whalePos.z, sim)
      if (!this.breached && whalePos.y > surface - 1.0 && T > 2.0) {
        this.breached = true
        this.spray.emitImpact(whalePos.x, whalePos.z, 0.75)
      }
      if (this.breached && T < 2.0) this.breached = false

      this.spray.step(simDt, this.ocean, sim)
    }
    this.lastWhaleY = whalePos.y

    this.sprayView.update(this.pixelScale(), uw)

    // ---- grade ----------------------------------------------------------
    this.grade.update({
      exposure: exposure * 0.95,
      uw,
      time: T,
      droplet: ramp(T, 5.9, 6.3) * (1 - ramp(T, 6.7, 7.1)) * 0.75,
      blast: TL.blast(T),
      caustic: uw * (0.35 + 0.65 * clarity),
    })
  }

  private pixelScale(): number {
    const h = this.renderer.domElement.clientHeight || 720
    return h / (2 * Math.tan((this.camera.fov * Math.PI) / 360))
  }

  /** internal handles, used by the debug console and the look-dev probes */
  readonly debug: Record<string, unknown> = {}

  /**
   * Surface height for probes: the analytic swell everywhere, plus the
   * simulated field where it exists (inside its patch it *replaces* the
   * analytic wall, exactly as the vertex shader does).
   */
  private surfaceHeight(x: number, z: number, t: number): number {
    const swell = this.ocean.swellHeight(x, z, t)
    const simH = this.sim?.heightAt(x, z)
    if (simH == null) return this.ocean.height(x, z, t)
    return swell + simH
  }

  /** advance the GPU ocean and pull one read-back a few times a second */
  private stepSim(T: number, dt: number, whalePos: THREE.Vector3, sim: number): void {
    const field = this.sim
    if (!field) return
    // the whale's vertical motion is what the sea feels
    const prevY = this.simLastWhaleY.y
    const vy = Number.isFinite(prevY) ? (whalePos.y - prevY) / Math.max(dt, 1e-4) : 0
    this.simLastWhaleY.y = whalePos.y
    const surface = this.surfaceHeight(whalePos.x, whalePos.z, sim)
    const near = Math.exp(-Math.pow((whalePos.y - surface) / 4.0, 2))
    const impulse = Math.max(-9, Math.min(9, -vy)) * 1.6 * near

    field.step(
      {
        target: this.ocean.wallAmp,
        crestX: this.ocean.crestX,
        crestZ: this.ocean.crestZ,
        whaleX: whalePos.x,
        whaleZ: whalePos.z,
        whaleImpulse: impulse,
        time: T,
      },
      Math.max(dt, 1 / 120),
      dt > 0.02 ? 2 : 1,
    )

    this.simTick++
    const every = this.quality === 'high' ? 2 : 3
    if (this.simTick % every === 0 && !this.simHarvesting) {
      this.simHarvesting = true
      void field.harvest().finally(() => {
        this.simHarvesting = false
      })
    }
  }

  render(): void {
    const t0 = performance.now()
    this.renderer.info.reset()
    this.grade.render()
    const now = t0
    if (this.lastRenderAt > 0) {
      const delta = now - this.lastRenderAt
      this.frameMsAvg = this.frameMsAvg * 0.88 + delta * 0.12
      this.fpsAvg = 1000 / Math.max(this.frameMsAvg, 0.5)
    }
    this.lastRenderAt = now
  }

  /** render one frame at time T and return it as a JPEG data URL (gallery) */
  capture(T: number): string {
    this.baking = true
    this.seek(T, true)
    this.grade.render()
    const url = this.renderer.domElement.toDataURL('image/jpeg', 0.86)
    this.baking = false
    return url
  }

  telemetry(): StageTelemetry {
    const census = this.spray.census()
    const info = this.renderer.info.render
    return {
      fps: this.fpsAvg,
      frameMs: this.frameMsAvg,
      particles: this.spray.capacity,
      spray: census.spray,
      foam: census.foam,
      bubbles: census.bubble + census.mist,
      triangles: info.triangles,
      drawCalls: info.calls,
      whaleVerts: this.whaleVerts,
      waveBands: this.ocean.waves.length + 1,
      wallAmp: this.ocean.wallAmp,
      simSeconds: TL.simTime(this.filmTime),
      sim: this.sim
        ? {
            grid: this.sim.stats.grid,
            size: this.sim.stats.size,
            updates: this.sim.stats.updates,
            substeps: this.sim.stats.substeps,
            foam: this.sim.stats.foam,
            crest: this.sim.stats.crest,
          }
        : null,
    }
  }

  get shot(): TL.Shot {
    return TL.shotAt(this.filmTime)
  }

  get exposure(): number {
    return this.exposureNow
  }

  dispose(): void {
    this.disposed = true
    this.sim?.dispose()
    this.sim = null
    this.renderer.dispose()
    this.grade.composer.dispose()
  }
}
