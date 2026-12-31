import {
  AudioLinesIcon,
  ClapperboardIcon,
  CompassIcon,
  ImageIcon,
  LibraryIcon,
  MessageCircleIcon,
  ScissorsIcon,
  SparklesIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react"

import { NavLink } from "@/components/nav-link"

const tabs: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/", label: "Explore", icon: CompassIcon, exact: true },
  { href: "/assistant", label: "Chat", icon: MessageCircleIcon },
  { href: "/video", label: "Video", icon: VideoIcon },
  { href: "/image", label: "Image", icon: ImageIcon },
  { href: "/audio", label: "Audio", icon: AudioLinesIcon },
  { href: "/edit", label: "Edit", icon: ScissorsIcon },
  { href: "/studios", label: "Studios", icon: ClapperboardIcon },
  { href: "/apps", label: "Apps", icon: SparklesIcon },
  { href: "/library", label: "Library", icon: LibraryIcon },
]

/** The main navigation on phones and tablets, where the top bar has no room for it. */
export function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="flex h-16 shrink-0 gap-0.5 border-t bg-background px-1.5 py-1.5 lg:hidden"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.href}
          href={tab.href}
          exact={tab.exact}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[12px] text-[11px]/3.5 font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-active:bg-secondary data-active:font-semibold data-active:text-foreground"
        >
          <tab.icon aria-hidden="true" className="size-5" />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
