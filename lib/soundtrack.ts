import type { Job } from "@/lib/generation"
import { SOUND_NAME_MAX, type SoundTrack } from "@/lib/retouch"

/** Music leaves room for what else there is to hear. */
const MUSIC_VOLUME = 60

/** A voiceover, music or effect the way it goes under a video to begin with. */
export function trackOf({ settings, outputs }: Job): SoundTrack {
  const music = settings.kind === "music"
  return {
    file: outputs[0].key,
    name: settings.prompt.slice(0, SOUND_NAME_MAX).trim(),
    volume: music ? MUSIC_VOLUME : 100,
    start: 0,
    loop: music || (settings.kind === "sound-effect" && settings.loop),
  }
}

/** How far a sound may be off the picture before it is put right, in seconds. */
const TOLERANCE = 0.25

const EVENTS = [
  "play",
  "playing",
  "pause",
  "waiting",
  "seeking",
  "seeked",
  "timeupdate",
  "volumechange",
  "ended",
] as const

export type PreviewTrack = SoundTrack & { id: number; url: string }

/**
 * Plays sounds along with a video, the way they would be laid under it:
 * whatever is done to the video, they follow.
 */
export function previewSound(video: HTMLVideoElement) {
  const players = new Map<number, HTMLAudioElement>()
  let tracks: PreviewTrack[] = []

  function follow() {
    const running = !video.paused && !video.seeking && video.readyState >= 3
    for (const track of tracks) {
      const player = players.get(track.id)!
      const { duration } = player
      const at = video.currentTime - track.start
      // Until its length is known it is only started, not placed.
      const over = duration > 0 && !track.loop && at >= duration
      player.volume = track.volume / 100
      player.muted = video.muted

      if (!running || at < 0 || over) {
        player.pause()
        continue
      }
      const wanted = track.loop && duration > 0 ? at % duration : at
      if (player.paused || Math.abs(player.currentTime - wanted) > TOLERANCE) {
        player.currentTime = wanted
      }
      if (player.paused) void player.play().catch(() => {})
    }
  }

  EVENTS.forEach((name) => video.addEventListener(name, follow))

  return {
    /** `volume` is for the sound the video has itself. */
    update(volume: number, next: PreviewTrack[]) {
      tracks = next
      for (const [id, player] of players) {
        if (tracks.some((track) => track.id === id)) continue
        player.pause()
        players.delete(id)
      }
      for (const track of tracks) {
        const player = players.get(track.id) ?? new Audio(track.url)
        player.loop = track.loop
        players.set(track.id, player)
      }
      video.volume = volume / 100
      follow()
    },
    stop() {
      EVENTS.forEach((name) => video.removeEventListener(name, follow))
      players.forEach((player) => player.pause())
      video.volume = 1
    },
  }
}
