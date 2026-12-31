import { generateText } from "ai"
import { log } from "./log"

import { CLIP_DIRECTOR_MODEL } from "@/lib/catalog"
import { toSee } from "@/src/trigger/shared"

/**
 * A vision model watches the clip, looks at the pictures and turns what the
 * member wants into a precise instruction for the video model, naming what
 * moves, what stays and what changes. `fallback` is used when it cannot.
 */
export async function directEdit({
  brief,
  request,
  known,
  clip,
  images,
  fallback,
}: {
  /** What kind of edit this is, and what must stay. */
  brief: string
  request: string
  /** Who and what is in the pictures; may be empty. */
  known: string
  clip: string | Uint8Array
  images: (string | Uint8Array)[]
  fallback: string
}) {
  let written = fallback
  try {
    const { text } = await generateText({
      model: CLIP_DIRECTOR_MODEL,
      instructions: `You direct a video-to-video model. You are given a reference clip, optional reference images of characters or objects, and the user's request. ${brief} Write one instruction of at most 120 words for the video model. Describe the clip's motion and camera concretely, say exactly what is replaced and by what (refer to the images as "the reference image(s)"), and what must stay. When some of the images are introduced by name, use those names, written exactly like that. Reply with the instruction only.`,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: [request, known].filter(Boolean).join("\n\n"),
            },
            { type: "file", data: toSee(clip), mediaType: "video/mp4" },
            ...images.map((image) => ({
              type: "image" as const,
              image: toSee(image),
            })),
          ],
        },
      ],
    })
    written = text.trim() || fallback
  } catch (error) {
    log.warn("Writing the direction failed, using the template", { error })
  }

  const direction = [written, known].filter(Boolean).join("\n\n")
  log.info("Direction written", { direction })
  return direction
}
