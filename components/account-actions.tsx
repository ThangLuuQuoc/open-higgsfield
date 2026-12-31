"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronsUpDownIcon,
  LogOutIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  UsersIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import { CreditsPill } from "@/components/credits-pill"
import { ThemeMenu } from "@/components/theme-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { selectOrganization, signOut } from "@/lib/auth/client"
import { AUTH_ADMIN_URL } from "@/lib/auth/config"
import { cn } from "@/lib/utils"

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || "?"

/** The active organization, the way to the others and to its members. */
function OrganizationMenu() {
  const router = useRouter()
  const { organizations, orgId, refresh } = useAuth()
  const active = organizations.find((organization) => organization.id === orgId)

  async function change(id: string) {
    if (id === orgId) return
    try {
      await selectOrganization(id)
    } catch (error) {
      console.error("Could not change organization", error)
    }
    // Also after a failure: the user may no longer be in that organization.
    await refresh()
    router.push("/")
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="lg" className="max-w-48 px-2" />}
        aria-label={active ? `Organization: ${active.name}` : "Choose an organization"}
      >
        <span className="flex size-5.5 shrink-0 items-center justify-center rounded-sm bg-raised text-[11px] font-semibold">
          {initial(active?.name ?? "")}
        </span>
        {/* The avatar alone until there is room for the name. */}
        <span className="truncate max-xl:hidden">
          {active?.name ?? "No organization"}
        </span>
        <ChevronsUpDownIcon className="text-faint max-xl:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {organizations.length > 0 && (
          <>
            <DropdownMenuRadioGroup value={orgId} onValueChange={change}>
              <DropdownMenuLabel>Organizations</DropdownMenuLabel>
              {organizations.map((organization) => (
                <DropdownMenuRadioItem key={organization.id} value={organization.id}>
                  <span className="truncate">{organization.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {AUTH_ADMIN_URL && active?.role.split(",").includes("owner") && (
          <DropdownMenuItem render={<a href={AUTH_ADMIN_URL} />}>
            <UsersIcon />
            Manage members
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<Link href="/choose-organization" />}>
          <PlusIcon />
          New organization
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function UserMenu() {
  const { user, refresh } = useAuth()
  if (!user) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar>
          <AvatarFallback className="bg-raised font-semibold text-foreground">
            {initial(user.name)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm text-foreground">{user.name}</span>
            <span className="truncate font-normal">{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {user.isSuperAdmin && (
          <DropdownMenuItem render={<Link href="/admin/plans" />}>
            <SlidersHorizontalIcon />
            Organization plans
          </DropdownMenuItem>
        )}
        <ThemeMenu />
        <DropdownMenuItem
          onClick={() => {
            void signOut()
              .catch((error) => console.error("Could not sign out", error))
              .then(refresh)
          }}
        >
          <LogOutIcon />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Sign-in for visitors; credits, plans, organization and account for
 * members. Empty until the platform has said which of the two this is.
 */
export function AccountActions() {
  const { isLoaded, isSignedIn, openSignIn } = useAuth()

  if (!isLoaded) return null

  if (!isSignedIn) {
    return (
      <>
        <Link
          href="/pricing"
          className={cn(
            buttonVariants({ variant: "ghost", size: "lg" }),
            "px-3.5 font-semibold"
          )}
        >
          Pricing
        </Link>
        <Button
          variant="ghost"
          size="lg"
          onClick={openSignIn}
          className="px-3.5 font-semibold"
        >
          Sign in
        </Button>
        <Link
          href="/sign-up"
          className={cn(buttonVariants({ size: "lg" }), "px-3.5 font-semibold")}
        >
          Sign up
        </Link>
      </>
    )
  }

  return (
    <>
      <CreditsPill />
      <Link
        href="/pricing"
        className={cn(
          buttonVariants({ size: "lg" }),
          "px-3.5 text-[13px] font-semibold max-lg:hidden"
        )}
      >
        Plans
      </Link>
      <OrganizationMenu />
      <UserMenu />
    </>
  )
}
