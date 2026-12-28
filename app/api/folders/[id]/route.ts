import { isUuid } from "@/lib/db"
import {
  FolderExistsError,
  deleteFolder,
  readFolderName,
  renameFolder,
} from "@/lib/folders"
import { FOLDER_NAME_MAX } from "@/lib/media"
import { requireMember } from "@/lib/server/session"

/** Renames one of the organization's folders. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/folders/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  const name = await readFolderName(request)
  if (!name) {
    return Response.json(
      {
        error: `Give the folder a name of up to ${FOLDER_NAME_MAX} characters.`,
      },
      { status: 400 }
    )
  }

  try {
    if (!isUuid(id) || !(await renameFolder(member.orgId, id, name))) {
      return Response.json({ error: "That folder is gone." }, { status: 404 })
    }
  } catch (error) {
    if (!(error instanceof FolderExistsError)) throw error
    return Response.json(
      { error: "There is already a folder with that name." },
      { status: 409 }
    )
  }
  return new Response(null, { status: 204 })
}

/** Deletes a folder and keeps what was in it. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/folders/[id]">
) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

  const { id } = await params
  if (isUuid(id)) await deleteFolder(member.orgId, id)
  return new Response(null, { status: 204 })
}
