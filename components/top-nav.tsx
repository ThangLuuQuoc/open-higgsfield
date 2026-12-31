import Link from "next/link"

import { AccountActions } from "@/components/account-actions"
import { Logo } from "@/components/logo"
import { NavLink } from "@/components/nav-link"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const navItemClass = cn(
  buttonVariants({ variant: "ghost" }),
  "rounded-md px-3 text-subtle max-xl:px-2 data-active:bg-secondary data-active:text-foreground"
)

export function TopNav() {
  return (
    <header className="flex h-15 shrink-0 items-center justify-between gap-3 px-4">
      <div className="flex items-center gap-5 max-xl:gap-3">
        <Link href="/" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {/* The mark alone until there is room for the name. */}
          <Logo className="max-xl:[&>span:last-child]:hidden" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 max-lg:hidden">
          <NavLink href="/" exact className={navItemClass}>
            Explore
          </NavLink>
          <NavLink href="/assistant" className={navItemClass}>
            Assistant
          </NavLink>
          <NavLink href="/video" className={navItemClass}>
            Video
          </NavLink>
          <NavLink href="/image" className={navItemClass}>
            Image
          </NavLink>
          <NavLink href="/audio" className={navItemClass}>
            Audio
          </NavLink>
          <NavLink href="/edit" className={navItemClass}>
            Edit
          </NavLink>
          <NavLink href="/studios" className={navItemClass}>
            Studios
          </NavLink>
          <NavLink href="/apps" className={navItemClass}>
            Apps
          </NavLink>
          <NavLink href="/library" className={navItemClass}>
            Library
          </NavLink>
        </nav>
      </div>
      <div className="flex items-center gap-2 sm:gap-2.5">
        <AccountActions />
      </div>
    </header>
  )
}
