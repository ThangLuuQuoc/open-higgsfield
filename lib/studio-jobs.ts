import { getLipsyncModel } from "@/lib/catalog"
import type {
  CinemaSettings,
  FilmSettings,
  GenerationSettings,
  LipsyncSettings,
  MarketingSettings,
} from "@/lib/generation"
import { CINEMA_CAMERAS, CINEMA_GENRES, findChoice, getAdFormat } from "@/lib/studios"

export type StudioSettings =
  | CinemaSettings
  | FilmSettings
  | LipsyncSettings
  | MarketingSettings

export function isStudioSettings(
  settings: GenerationSettings
): settings is StudioSettings {
  return (
    settings.kind === "cinema" ||
    settings.kind === "film" ||
    settings.kind === "lipsync" ||
    settings.kind === "marketing"
  )
}

/** The name and short facts a studio generation is listed under. */
export function describeStudioJob(settings: StudioSettings) {
  const size = [settings.resolution, `${settings.duration}s`]

  switch (settings.kind) {
    case "cinema":
      return {
        title: `Cinema · ${findChoice(CINEMA_GENRES, settings.genre)?.name ?? settings.genre}`,
        type: "Cinema shot",
        specs: [
          ...size,
          settings.aspectRatio,
          findChoice(CINEMA_CAMERAS, settings.camera)?.name ?? settings.camera,
        ],
      }
    case "film":
      return {
        title: `Film · ${settings.prompt}`,
        type: "Film",
        specs: [
          ...size,
          settings.aspectRatio,
          `${settings.clips.length} shots`,
        ],
      }
    case "lipsync": {
      const model = getLipsyncModel(settings.model)
      return {
        title: `Lipsync · ${model?.name ?? settings.model}`,
        type: "Lipsync video",
        // An adaptive model took the portrait's shape, not the chosen one.
        specs: model?.adaptiveRatio ? size : [...size, settings.aspectRatio],
      }
    }
    case "marketing":
      return {
        title: `Marketing · ${getAdFormat(settings.format)?.name ?? settings.format}`,
        type: "Video ad",
        specs: [...size, settings.aspectRatio],
      }
  }
}
