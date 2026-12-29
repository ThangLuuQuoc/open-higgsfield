import type { Metadata } from "next"

import { EditRoom } from "@/components/edit/edit-room"

export const metadata: Metadata = { title: "Edit" }

export default function EditPage() {
  return <EditRoom />
}
