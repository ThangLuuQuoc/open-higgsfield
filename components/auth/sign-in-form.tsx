"use client"

import { useState } from "react"
import Link from "next/link"

import { AuthField } from "@/components/auth/auth-field"
import { useAuth } from "@/components/auth/auth-provider"
import { useSubmit } from "@/components/auth/use-submit"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  AuthError,
  discoverSignIn,
  requestPasswordReset,
  resendVerification,
  signInWithPassword,
  startSso,
  type SignInMethod,
} from "@/lib/auth/client"

const linkClass =
  "rounded-sm text-[13px] font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"

/**
 * Asks for the email first: a company with its own sign-in is sent there,
 * everyone else is asked for a password.
 */
export function SignInForm({
  returnTo,
  notice,
}: {
  /** Where a company's sign-in comes back to; this page if left out. */
  returnTo?: string
  /** Why the visitor is back here, until they try again. */
  notice?: string | null
}) {
  const { refresh } = useAuth()
  const { busy, error, submit } = useSubmit()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [method, setMethod] = useState<SignInMethod | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  const goToSso = (providerId: string) =>
    startSso(providerId, returnTo ?? location.pathname + location.search)

  function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSent(null)
    void submit(async () => {
      if (!method) {
        const found = await discoverSignIn(email)
        if (found.authType === "sso" && found.enforceSso) {
          await goToSso(found.providerId)
        } else {
          setMethod(found)
        }
        return
      }

      try {
        await signInWithPassword(email, password)
      } catch (cause) {
        if (
          cause instanceof AuthError &&
          cause.code === "SSO_REQUIRED" &&
          cause.providerId
        ) {
          await goToSso(cause.providerId)
          return
        }
        throw cause
      }
      await refresh()
    })
  }

  function onForgot() {
    setSent(null)
    void submit(async () => {
      await requestPasswordReset(email)
      setSent(`If ${email} has an account, a link to set a new password is on its way.`)
    })
  }

  function onResend() {
    void submit(async () => {
      await resendVerification(email)
      setSent(`We sent a new confirmation link to ${email}.`)
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <AuthField
        label="Email"
        type="email"
        autoComplete="username"
        autoFocus
        value={email}
        onChange={(event) => {
          setEmail(event.target.value)
          setMethod(null)
        }}
      />
      {method && (
        <AuthField
          label="Password"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          action={
            <button
              type="button"
              disabled={busy}
              onClick={onForgot}
              className={linkClass}
            >
              Forgot password?
            </button>
          }
        />
      )}

      {error ? (
        <p role="alert" className="text-[13px] text-destructive">
          {error.code === "EMAIL_NOT_VERIFIED" ? (
            <>
              Open the link we emailed you first.{" "}
              <button
                type="button"
                disabled={busy}
                onClick={onResend}
                className={linkClass}
              >
                Send it again
              </button>
            </>
          ) : (
            error.message
          )}
        </p>
      ) : (
        (sent ?? notice) && (
          <p role="status" className="text-[13px] text-muted-foreground">
            {sent ?? notice}
          </p>
        )
      )}

      <Button type="submit" size="lg" disabled={busy} className="h-10 font-semibold">
        {busy && <Spinner data-icon="inline-start" />}
        {method ? "Sign in" : "Continue"}
      </Button>
      {method?.authType === "sso" && (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={() => void submit(() => goToSso(method.providerId))}
          className="h-10 font-semibold"
        >
          Use your company&apos;s sign-in
        </Button>
      )}

      <p className="text-center text-[13px] text-muted-foreground">
        New to OpenStudio?{" "}
        <Link href="/sign-up" className={linkClass}>
          Create an account
        </Link>
      </p>
    </form>
  )
}
