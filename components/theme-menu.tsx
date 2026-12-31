"use client"

import { useSyncExternalStore } from "react"
import { MoonIcon, PaletteIcon, SunIcon } from "lucide-react"

import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import {
  ACCENTS,
  DEFAULT_THEME,
  MODES,
  SURFACES,
  THEME_KEY,
  parseTheme,
  type Theme,
} from "@/lib/theme"

/** What is on screen, whether or not the browser keeps it. */
let shown: Theme | null = null
const listeners = new Set<() => void>()

function read() {
  if (shown) return shown
  try {
    shown = parseTheme(localStorage.getItem(THEME_KEY))
  } catch {
    shown = DEFAULT_THEME
  }
  return shown
}

function show(theme: Theme) {
  shown = theme
  Object.assign(document.documentElement.dataset, theme)
  listeners.forEach((listener) => listener())
}

function pick(change: Partial<Theme>) {
  const theme = { ...read(), ...change }
  show(theme)
  try {
    localStorage.setItem(
      THEME_KEY,
      `${theme.surface} ${theme.accent} ${theme.mode}`
    )
  } catch {
    // Private windows may refuse; then it holds until the page is closed.
  }
}

/** Another tab changed it. */
function follow({ key, newValue }: StorageEvent) {
  if (key === THEME_KEY) show(parseTheme(newValue))
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", follow)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("storage", follow)
  }
}

/** Part of the account menu: light or dark, the background and the accent. */
export function ThemeMenu() {
  const theme = useSyncExternalStore(subscribe, read, () => DEFAULT_THEME)

  return (
    <DropdownMenuSub>
      {/* While it opens on hover, it does not listen to clicks of a mouse. */}
      <DropdownMenuSubTrigger openOnHover={false}>
        <PaletteIcon />
        Theme
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-44">
        <DropdownMenuRadioGroup
          value={theme.mode}
          onValueChange={(mode) => pick({ mode })}
        >
          <DropdownMenuLabel>Mode</DropdownMenuLabel>
          {MODES.map(({ id, name }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              {id === "light" ? <SunIcon /> : <MoonIcon />}
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={theme.surface}
          onValueChange={(surface) => pick({ surface })}
        >
          <DropdownMenuLabel>Background</DropdownMenuLabel>
          {SURFACES.map(({ id, name }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              {/* The swatch is a small piece of the theme it stands for. */}
              <span
                data-mode={theme.mode}
                data-surface={id}
                className="size-4 rounded-sm border border-input bg-linear-to-br from-background from-50% to-secondary to-50%"
              />
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={theme.accent}
          onValueChange={(accent) => pick({ accent })}
        >
          <DropdownMenuLabel>Color</DropdownMenuLabel>
          {ACCENTS.map(({ id, name }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              <span
                data-mode={theme.mode}
                data-accent={id}
                className="size-4 rounded-full bg-primary"
              />
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
