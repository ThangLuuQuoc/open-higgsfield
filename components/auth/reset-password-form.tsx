"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { AuthField } from "@/components/auth/auth-field"
import { useSubmit } from "@/components/auth/use-submit"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { resetPassword } from "@/lib/auth/client"

/** Sets a new password with the token from the emailed link. */
export function ResetPasswordForm() {
  const router = useRouter()
  const token = useSearchParams().get("token")
  const { busy, error, submit } = useSubmit()
  const [password, setPassword] = useState("")

  if (!token) {
    return (
      <p role="alert" className="text-sm/5.5 text-destructive">
        This link has expired or was already used. Ask for a new one from the
        sign-in page.
      </p>
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit(async () => {
          await resetPassword(token, password)
          router.replace("/sign-in?reset")
        })
      }}
      className="flex flex-col gap-4"
    >
      <AuthField
        label="New password"
        type="password"
        autoComplete="new-password"
        autoFocus
        minLength={8}
        maxLength={128}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error.message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy} className="h-10 font-semibold">
        {busy && <Spinner data-icon="inline-start" />}
        Save password
      </Button>
    </form>
  )
}
