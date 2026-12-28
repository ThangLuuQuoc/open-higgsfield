import { useState } from "react"

import { AuthError } from "@/lib/auth/client"

/** Runs an account action one at a time and keeps what went wrong. */
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AuthError | null>(null)

  async function submit(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      if (!(cause instanceof AuthError)) console.error(cause)
      setError(
        cause instanceof AuthError
          ? cause
          : new AuthError("Something went wrong. Try again.")
      )
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, submit }
}
