"use client"

import { useState } from "react"

import { AuthField } from "@/components/auth/auth-field"
import { useSubmit } from "@/components/auth/use-submit"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  AuthError,
  resendVerification,
  signUp,
  startSso,
} from "@/lib/auth/client"

/** Creates an account, which works once its email has been confirmed. */
export function SignUpForm() {
  const { busy, error, submit } = useSubmit()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [sent, setSent] = useState(false)

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    void submit(async () => {
      try {
        await signUp(name, email, password)
        setSent(true)
      } catch (cause) {
        if (
          cause instanceof AuthError &&
          cause.code === "SSO_REQUIRED" &&
          cause.providerId
        ) {
          await startSso(cause.providerId, "/")
          return
        }
        throw cause
      }
    })
  }

  const alert = error && (
    <p role="alert" className="text-[13px] text-destructive">
      {error.message}
    </p>
  )

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm/5.5">
          Check <span className="font-semibold">{email}</span> for a link that
          confirms your account. It works for one hour. If you already have an
          account, no mail is sent: sign in instead.
        </p>
        {alert}
        <Button
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={() => void submit(() => resendVerification(email))}
          className="h-10 font-semibold"
        >
          {busy && <Spinner data-icon="inline-start" />}
          Send the link again
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <AuthField
        label="Name"
        autoComplete="name"
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <AuthField
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <AuthField
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={128}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {alert}
      <Button type="submit" size="lg" disabled={busy} className="h-10 font-semibold">
        {busy && <Spinner data-icon="inline-start" />}
        Create account
      </Button>
    </form>
  )
}
