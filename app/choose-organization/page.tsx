import type { Metadata } from "next"

import { AuthPage } from "@/components/auth/auth-page"
import { ChooseOrganization } from "@/components/auth/choose-organization"

export const metadata: Metadata = { title: "Choose an organization" }

export default function ChooseOrganizationPage() {
  return (
    <AuthPage
      title="Your organization"
      description="It owns the credits and everything you generate."
    >
      <ChooseOrganization />
    </AuthPage>
  )
}
