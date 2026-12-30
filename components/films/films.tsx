"use client"

import { FilmIcon } from "lucide-react"

import { Documents } from "@/components/studios/documents"
import { FILMS_PATH, filmTitle } from "@/lib/film"
import { createFilm, useFilms } from "@/lib/film-store"

/** The organization's films of several shots, and the way to a new one. */
export function Films() {
  const { tiles, failed, retry } = useFilms()

  return (
    <Documents
      name="film"
      names="Films"
      path={FILMS_PATH}
      icon={FilmIcon}
      tiles={tiles?.map((film) => ({
        ...film,
        title: filmTitle(film),
        facts:
          film.shots === 0
            ? ["No shots yet"]
            : [
                `${film.shots} ${film.shots === 1 ? "shot" : "shots"}`,
                `${film.seconds}s`,
              ],
      }))}
      failed={failed}
      retry={retry}
      create={createFilm}
      empty={{
        title: "From a script to a film",
        description:
          "Write the story, split it into shots, film each one with the same cast and camera, and join them into one video.",
      }}
    />
  )
}
