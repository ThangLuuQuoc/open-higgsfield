import type { Metadata } from "next"

import { AuthPage } from "@/components/auth/auth-page"
import { SignInPageForm } from "@/components/auth/sign-in-page"

export const metadata: Metadata = { title: "Sign in" }

export default function SignInPage() {
  return (
    <AuthPage title="Sign in" description="Use your company or OpenStudio account.">
      <SignInPageForm />
    </AuthPage>
  )
}
