import { NavLink } from "@/components/nav-link"

const tabClass =
  "rounded-md font-heading text-[26px]/7.5 font-bold tracking-[-0.01em] text-faint uppercase outline-none transition-colors hover:text-soft focus-visible:ring-3 focus-visible:ring-ring/50 data-active:text-foreground"

/** The two halves of the library: what was made, and what to make it with. */
export function LibraryTabs() {
  return (
    <nav aria-label="Library" className="flex items-center gap-4">
      <NavLink href="/library" exact className={tabClass}>
        Library
      </NavLink>
      <NavLink href="/library/elements" className={tabClass}>
        Elements
      </NavLink>
    </nav>
  )
}
