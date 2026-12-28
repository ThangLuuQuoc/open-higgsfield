import { ElementError } from "@/lib/elements"
import { MissingFileError } from "@/lib/storage"

/** Runs a change of an element and answers with why it was refused, if it was. */
export async function answerElement(change: () => Promise<Response>) {
  try {
    return await change()
  } catch (error) {
    if (error instanceof ElementError) {
      return Response.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof MissingFileError) {
      return Response.json(
        { error: "One of the pictures is no longer stored. Add it again." },
        { status: 409 }
      )
    }
    throw error
  }
}
