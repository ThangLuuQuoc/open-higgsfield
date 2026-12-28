import { Suspense } from "react"
import type { Metadata } from "next"

import { FilmEditor } from "@/components/films/film-editor"

export const metadata: Metadata = { title: "Film · Cinema Studio" }

export default function FilmPage({
  params,
}: PageProps<"/studios/cinema/films/[id]">) {
  return (
    <Suspense>
      {params.then(({ id }) => (
        <FilmEditor key={id} id={id} />
      ))}
    </Suspense>
  )
}
