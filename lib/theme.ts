/** What is behind everything. The colours are in `app/globals.css`. */
export const SURFACES = [
  { id: "studio", name: "Studio" },
  { id: "zinc", name: "Zinc" },
  { id: "slate", name: "Slate" },
] as const

/** The colour of buttons, links and whatever is picked. Also there. */
export const ACCENTS = [
  { id: "lime", name: "Lime" },
  { id: "silver", name: "Silver" },
  { id: "indigo", name: "Indigo" },
  { id: "violet", name: "Violet" },
  { id: "rose", name: "Rose" },
  { id: "amber", name: "Amber" },
  { id: "emerald", name: "Emerald" },
  { id: "cyan", name: "Cyan" },
] as const

export type Theme = {
  surface: (typeof SURFACES)[number]["id"]
  accent: (typeof ACCENTS)[number]["id"]
}

export const DEFAULT_THEME: Theme = { surface: "studio", accent: "lime" }

/** Kept by the browser, as "slate cyan". */
export const THEME_KEY = "openstudio:theme"

/** Reads what the browser kept; whatever is not on the lists is the default. */
export function parseTheme(kept: string | null): Theme {
  const [surface, accent] = (kept ?? "").split(" ")
  return {
    surface:
      SURFACES.find(({ id }) => id === surface)?.id ?? DEFAULT_THEME.surface,
    accent: ACCENTS.find(({ id }) => id === accent)?.id ?? DEFAULT_THEME.accent,
  }
}

/**
 * Runs in the page's head, before anything is painted, so that a page never
 * shows in one theme and then changes to another. A name that is not in the
 * stylesheet changes nothing.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t){t=t.split(" ");var d=document.documentElement.dataset;d.surface=t[0];d.accent=t[1]}}catch(e){}`
