import { openStream } from "@/lib/media/devices"
import { IN_RATE, level, OUT_RATE } from "./live-pure"

/* The microphone (16 kHz mono PCM16 in 40 ms chunks) and the speaker (24 kHz, played gapless). */

/** Runs in the audio thread: averages the device's rate down to 16 kHz and posts Int16 chunks. A Blob, so it also loads from file://. */
const WORKLET = `registerProcessor("leen-mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / ${IN_RATE}; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(640); this.len = 0 }
  process(inputs) {
    const ch = inputs[0][0]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.n++; this.at++
      if (this.at < this.step) continue
      this.at -= this.step
      this.out[this.len++] = Math.max(-1, Math.min(1, this.sum / this.n)) * 32767
      this.sum = 0; this.n = 0
      if (this.len === this.out.length) { this.port.postMessage(this.out.slice()); this.len = 0 }
    }
    return true
  }
})`

export type Mic = { stop: () => void }
/** Opens the microphone (asks for permission the first time). Fails with a translated message. */
export async function openMic(on: (pcm: Int16Array, loud: number) => void, onEnd: () => void): Promise<Mic> {
  const stream = await openStream({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }, "ask.mic.none", "ask.mic.denied")
  const ctx = new AudioContext()
  const stop = () => { stream.getTracks().forEach((x) => x.stop()); void ctx.close().catch(() => {}) }
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }))
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    await ctx.resume()
    const node = new AudioWorkletNode(ctx, "leen-mic", { numberOfOutputs: 0 })
    node.port.onmessage = (e: MessageEvent<Int16Array>) => on(e.data, level(e.data))
    ctx.createMediaStreamSource(stream).connect(node)
    stream.getAudioTracks()[0]?.addEventListener("ended", onEnd) // unplugged, or the permission was taken back
  } catch (e) { stop(); throw e }
  return { stop }
}

export type Speaker = { play: (pcm: Int16Array) => void; left: () => number; clear: () => void; close: () => void }
/** Call from the click that opens Ask Leen: browsers only let sound start from one. */
export function openSpeaker(): Speaker {
  const ctx = new AudioContext()
  void ctx.resume().catch(() => {})
  let next = 0
  const playing = new Set<AudioBufferSourceNode>()
  const clear = () => { for (const s of playing) s.stop(); playing.clear(); next = 0 }
  return {
    play: (pcm) => {
      if (!pcm.length) return
      const buf = ctx.createBuffer(1, pcm.length, OUT_RATE), ch = buf.getChannelData(0)
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768
      const s = ctx.createBufferSource()
      s.buffer = buf
      s.connect(ctx.destination)
      s.onended = () => playing.delete(s)
      next = Math.max(next, ctx.currentTime + 0.06)
      s.start(next)
      next += buf.duration
      playing.add(s)
    },
    /** seconds still to be heard */
    left: () => (playing.size ? Math.max(0, next - ctx.currentTime) : 0),
    clear,
    close: () => { clear(); void ctx.close().catch(() => {}) },
  }
}
