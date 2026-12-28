import type { Metadata } from "next"
import Link from "next/link"

import { AuthPage } from "@/components/auth/auth-page"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"

export const metadata: Metadata = { title: "Set a new password" }

export default function ResetPasswordPage() {
  return (
    <AuthPage
      title="Set a new password"
      description="At least 8 characters."
      footer={
        <Link href="/sign-in" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <ResetPasswordForm />
    </AuthPage>
  )
}
