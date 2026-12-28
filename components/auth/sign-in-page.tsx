"use client"

import { useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { useAuth } from "@/components/auth/auth-provider"
import { SignInForm } from "@/components/auth/sign-in-form"
import { returnErrorMessage, safeReturnTo } from "@/lib/auth/client"

/** The form on its own page, which leaves once someone is signed in. */
export function SignInPageForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { isSignedIn } = useAuth()
  const returnTo = safeReturnTo(params.get("redirect"))
  const error = params.get("error")

  useEffect(() => {
    if (isSignedIn) router.replace(returnTo)
  }, [isSignedIn, returnTo, router])

  return (
    <SignInForm
      returnTo={returnTo}
      notice={
        params.has("reset")
          ? "Your password is changed. Sign in with the new one."
          : error && returnErrorMessage(error)
      }
    />
  )
}
