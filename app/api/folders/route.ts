import {
  FolderExistsError,
  createFolder,
  listFolders,
  readFolderName,
} from "@/lib/folders"
import { FOLDER_NAME_MAX } from "@/lib/media"
import { requireMember } from "@/lib/server/session"

/** The folders of the organization's library. */
export async function GET() {
  const member = await requireMember("generation:read")
  if (member.error) return member.error

  return Response.json({ folders: await listFolders(member.orgId) })
}

/** Makes a folder every member of the organization sees. */
export async function POST(request: Request) {
  const member = await requireMember("generation:create")
  if (member.error) return member.error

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
    return Response.json({
      folder: await createFolder(member.orgId, member.userId, name),
    })
  } catch (error) {
    if (!(error instanceof FolderExistsError)) throw error
    return Response.json(
      { error: "There is already a folder with that name." },
      { status: 409 }
    )
  }
}
