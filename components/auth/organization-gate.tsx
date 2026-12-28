"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/components/auth/auth-provider"

/**
 * Everything here belongs to an organization, so someone signed in without
 * one is sent to choose or create it. A super-admin may only be here to give
 * organizations their plans, and needs none for that.
 */
export function OrganizationGate() {
  const router = useRouter()
  const { user, orgId } = useAuth()
  const missing = user !== null && !user.isSuperAdmin && orgId === null

  useEffect(() => {
    if (missing) router.replace("/choose-organization")
  }, [missing, router])

  return null
}
