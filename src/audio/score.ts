/**
 * WebAudio performance of the score the core synthesizes: a Minnaert bubble
 * bank, whitewater, a pressure thump for the lip, a blowhole breath, the
 * formant humpback call, and the 7.46 s acoustic cliff (a low-pass that closes
 * as the lens goes under, exactly like `audio/score.py`'s underwater cutoff).
 *
 * Everything is generated from `core/audio.ts` buffers at enable() time, so the
 * app still ships zero audio files.
 */

import {
  breathSample,
  bubbleSample,
  reverbIR,
  scoreEvents,
  thumpSample,
  whaleCallSample,
  whitewaterSample,
  type AudioEvent,
} from '../core/audio'

export class Score {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private seaGain: GainNode | null = null
  private seaFilter: BiquadFilterNode | null = null
  private diveFilter: BiquadFilterNode | null = null
  private reverb: ConvolverNode | null = null
  private bubbles: AudioBuffer[] = []
  private thump: AudioBuffer | null = null
  private breath: AudioBuffer | null = null
  private call: AudioBuffer | null = null
  private rawThump: Float32Array | null = null
  private rawCall: Float32Array | null = null
  private lastT = 0
  private nextEvent = 0
  enabled = false
  private volume = 0.85

  /** must be called from a user gesture */
  async enable(): Promise<void> {
    if (this.ctx) {
      await this.ctx.resume()
      this.enabled = true
      if (this.master) this.master.gain.value = this.volume
      return
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    this.ctx = ctx
    await ctx.resume()

    const master = ctx.createGain()
    master.gain.value = this.volume
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 12
    comp.ratio.value = 3.5
    comp.attack.value = 0.006
    comp.release.value = 0.28
    master.connect(comp).connect(ctx.destination)
    this.master = master

    // the dive filter: 18 kHz above the surface, ~380 Hz below it
    const dive = ctx.createBiquadFilter()
    dive.type = 'lowpass'
    dive.frequency.value = 18000
    dive.Q.value = 0.6
    dive.connect(master)
    this.diveFilter = dive

    // reverb send
    const [irl, irr] = reverbIR(ctx.sampleRate, 1.9)
    const conv = ctx.createConvolver()
    conv.buffer = this.stereoBuffer(irl, irr)
    const wet = ctx.createGain()
    wet.gain.value = 0.32
    conv.connect(wet).connect(dive)
    this.reverb = conv

    // ambient sea: a looping bed of bubbles, filtered
    const sea = ctx.createBufferSource()
    const bed = whitewaterSample(4.0, ctx.sampleRate, 0x9e1)
    sea.buffer = this.monoBuffer(bed)
    sea.loop = true
    const seaFilter = ctx.createBiquadFilter()
    seaFilter.type = 'bandpass'
    seaFilter.frequency.value = 900
    seaFilter.Q.value = 0.5
    const seaGain = ctx.createGain()
    seaGain.gain.value = 0.14
    sea.connect(seaFilter).connect(seaGain).connect(dive)
    sea.start()
    this.seaFilter = seaFilter
    this.seaGain = seaGain

    // bubble bank: 14 radii from 1.5 mm to 3.4 cm
    this.bubbles = []
    for (let i = 0; i < 14; i++) {
      const r = 0.0015 * Math.pow(1.32, i)
      this.bubbles.push(this.monoBuffer(bubbleSample(r, ctx.sampleRate)))
    }
    const th = thumpSample(ctx.sampleRate)
    this.rawThump = th
    this.thump = this.monoBuffer(th)
    this.breath = this.monoBuffer(breathSample(ctx.sampleRate))
    const call = whaleCallSample(ctx.sampleRate)
    this.rawCall = call
    this.call = this.monoBuffer(call)

    this.enabled = true
    this.lastT = 0
    this.nextEvent = 0
  }

  disable(): void {
    this.enabled = false
    if (this.master) this.master.gain.value = 0
    void this.ctx?.suspend()
  }

  private monoBuffer(data: Float32Array): AudioBuffer {
    const ctx = this.ctx as AudioContext
    const buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
    buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0)
    return buf
  }

  private stereoBuffer(l: Float32Array, r: Float32Array): AudioBuffer {
    const ctx = this.ctx as AudioContext
    const buf = ctx.createBuffer(2, l.length, ctx.sampleRate)
    buf.copyToChannel(l as Float32Array<ArrayBuffer>, 0)
    buf.copyToChannel(r as Float32Array<ArrayBuffer>, 1)
    return buf
  }

  /** play one synthesized hit */
  private play(buf: AudioBuffer | null, gain: number, rate = 1, toReverb = 0.18): void {
    if (!this.ctx || !buf || !this.diveFilter) return
    const src = this.ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = rate
    const g = this.ctx.createGain()
    g.gain.value = gain
    src.connect(g).connect(this.diveFilter)
    if (toReverb > 0 && this.reverb) {
      const send = this.ctx.createGain()
      send.gain.value = toReverb
      g.connect(send).connect(this.reverb)
    }
    src.start()
  }

  private fire(e: AudioEvent): void {
    switch (e.kind) {
      case 'bubble': {
        const n = 3 + Math.floor(Math.random() * 5)
        for (let i = 0; i < n; i++) {
          const b = this.bubbles[Math.floor(Math.random() * this.bubbles.length)]
          this.play(b, e.gain * (0.16 + Math.random() * 0.24), 0.85 + Math.random() * 0.4, 0.1)
        }
        break
      }
      case 'impact': {
        this.play(this.thump, e.gain * 0.95, 1, 0.45)
        for (let i = 0; i < 22; i++) {
          const b = this.bubbles[Math.floor(Math.random() * this.bubbles.length)]
          this.play(b, e.gain * (0.1 + Math.random() * 0.2), 0.8 + Math.random() * 0.6, 0.2)
        }
        break
      }
      case 'breath':
        this.play(this.breath, e.gain * 0.75, 1, 0.3)
        break
      case 'call':
        this.play(this.call, e.gain * 0.9, 1, 0.55)
        break
      case 'heartbeat':
        this.play(this.thump, e.gain * 0.35, 1.55, 0.1)
        break
    }
  }

  /**
   * Called every frame: keeps the acoustic environment in sync with the film
   * clock and fires the score events that the clock just passed.
   */
  update(T: number, uw: number, seaState: number): void {
    if (!this.enabled || !this.ctx) return
    const events = scoreEvents()
    if (T < this.lastT - 0.2) {
      // the film looped
      this.nextEvent = 0
    }
    this.lastT = T

    // the cliff: the sea closes over the lens at 7.46 s
    if (this.diveFilter) {
      const f = 18000 * Math.pow(380 / 18000, uw)
      this.diveFilter.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.05)
    }
    if (this.seaGain && this.seaFilter) {
      this.seaGain.gain.setTargetAtTime(0.05 + 0.16 * seaState * (1 - uw * 0.5), this.ctx.currentTime, 0.2)
      this.seaFilter.frequency.setTargetAtTime(700 + 900 * seaState - 350 * uw, this.ctx.currentTime, 0.2)
    }

    while (this.nextEvent < events.length && events[this.nextEvent].at <= T) {
      this.fire(events[this.nextEvent])
      this.nextEvent++
    }
  }

  get contextState(): string {
    return this.ctx?.state ?? 'off'
  }

  /** raw synthesized score length, for the HUD */
  get callSeconds(): number {
    return this.rawCall ? this.rawCall.length / (this.ctx?.sampleRate ?? 48000) : 0
  }

  get impactSeconds(): number {
    return this.rawThump ? this.rawThump.length / (this.ctx?.sampleRate ?? 48000) : 0
  }
}
