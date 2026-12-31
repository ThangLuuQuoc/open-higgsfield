"use client"

import { ScissorsLineDashedIcon } from "lucide-react"

import { Documents } from "@/components/studios/documents"
import { MONTAGE_PATH, montageTitle } from "@/lib/montage"
import { createMontage, useMontages } from "@/lib/montage-store"

/** The organization's montages, and the way to a new one. */
export function Montages() {
  const { tiles, failed, retry } = useMontages()

  return (
    <Documents
      name="montage"
      names="Montages"
      path={MONTAGE_PATH}
      icon={ScissorsLineDashedIcon}
      tiles={tiles?.map((montage) => ({
        ...montage,
        title: montageTitle(montage),
        facts:
          montage.lines === 0
            ? ["No script yet"]
            : [
                `${montage.lines} ${montage.lines === 1 ? "line" : "lines"}`,
                `About ${montage.seconds}s`,
              ],
      }))}
      failed={failed}
      retry={retry}
      create={createMontage}
      empty={{
        title: "Your own footage, cut into an ad",
        description:
          "Add the clips and photos you have. A script is written for them, a voice reads it, and they are cut together with captions and music. It can follow the rhythm of an ad you like.",
      }}
    />
  )
}
