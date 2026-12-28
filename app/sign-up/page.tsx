import type { Metadata } from "next"
import Link from "next/link"

import { AuthPage } from "@/components/auth/auth-page"
import { SignUpForm } from "@/components/auth/sign-up-form"

export const metadata: Metadata = { title: "Create an account" }

export default function SignUpPage() {
  return (
    <AuthPage
      title="Create an account"
      description="You set up or join an organization next."
      footer={
        <>
          Already have an account?
          <Link href="/sign-in" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthPage>
  )
}
