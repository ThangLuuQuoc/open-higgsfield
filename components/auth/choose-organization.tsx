"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronRightIcon } from "lucide-react"

import { AuthField } from "@/components/auth/auth-field"
import { useAuth } from "@/components/auth/auth-provider"
import { useSubmit } from "@/components/auth/use-submit"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { createOrganization, selectOrganization } from "@/lib/auth/client"

/** Lists the user's organizations and creates new ones. */
export function ChooseOrganization() {
  const router = useRouter()
  const { isLoaded, isSignedIn, organizations, refresh } = useAuth()
  const { busy, error, submit } = useSubmit()
  const [name, setName] = useState("")

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace("/sign-in?redirect=/choose-organization")
    }
  }, [isLoaded, isSignedIn, router])

  if (!isSignedIn) return <Spinner className="mx-auto size-6 text-muted-foreground" />

  const enter = (action: () => Promise<void>) =>
    void submit(async () => {
      await action()
      await refresh()
      router.push("/")
    })

  return (
    <div className="flex flex-col gap-5">
      {organizations.length > 0 && (
        <ul className="flex flex-col gap-2 border-b pb-5">
          {organizations.map((organization) => (
            <li key={organization.id}>
              <Button
                variant="outline"
                size="lg"
                disabled={busy}
                onClick={() => enter(() => selectOrganization(organization.id))}
                className="h-11 w-full justify-between px-3"
              >
                <span className="truncate">{organization.name}</span>
                <ChevronRightIcon data-icon="inline-end" className="text-faint" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          enter(() => createOrganization(name.trim()))
        }}
        className="flex flex-col gap-4"
      >
        <AuthField
          label={organizations.length > 0 ? "New organization" : "Name"}
          autoComplete="organization"
          maxLength={80}
          pattern=".*\S.*"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {error && (
          <p role="alert" className="text-[13px] text-destructive">
            {error.message}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy} className="h-10 font-semibold">
          {busy && <Spinner data-icon="inline-start" />}
          Create organization
        </Button>
      </form>
    </div>
  )
}
