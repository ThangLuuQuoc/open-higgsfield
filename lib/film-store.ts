"use client"

import { createDocumentStore, type DocumentState } from "@/lib/document-store"
import type { Film, FilmCard, FilmLook, FilmShot } from "@/lib/film"

export type FilmState = DocumentState<Film>

const store = createDocumentStore<Film, FilmCard>({
  name: "film",
  url: "/api/films",
})

export const useFilm = store.useDocument
export const useFilms = store.useDocuments
export const createFilm = store.create
export const deleteFilm = store.remove
export const editFilm = store.edit
export const reloadFilm = store.reload
export const retrySave = store.retrySave
export const dismissNotice = store.dismissNotice

export function editLook(look: Partial<FilmLook>) {
  editFilm((film) => ({ look: { ...film.look, ...look } }))
}

export function editShot(id: string, change: Partial<FilmShot>) {
  editFilm((film) => ({
    shots: film.shots.map((shot) =>
      shot.id === id ? { ...shot, ...change } : shot
    ),
  }))
}

/** Swaps a shot with the one before it (-1) or after it (1). */
export function moveShot(id: string, by: -1 | 1) {
  editFilm(({ shots }) => {
    const from = shots.findIndex((shot) => shot.id === id)
    const moved = [...shots]
    const [shot] = moved.splice(from, 1)
    moved.splice(from + by, 0, shot)
    return { shots: moved }
  })
}

export function removeShot(id: string) {
  const { shots } = store.current() ?? { shots: [] }
  const index = shots.findIndex((shot) => shot.id === id)
  if (index < 0) return

  editFilm(() => ({ shots: shots.toSpliced(index, 1) }), {
    text: `Shot ${index + 1} was removed.`,
    undo: () =>
      editFilm((film) => ({
        shots: film.shots.toSpliced(index, 0, shots[index]),
      })),
  })
}
