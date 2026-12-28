"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { SignInForm } from "@/components/auth/sign-in-form"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { loadAccount, type Account } from "@/lib/auth/client"

type Auth = {
  /** False until the platform has said who this is. */
  isLoaded: boolean
  account: Account | null
  /** Asks the platform again, after signing in or changing organization. */
  refresh: () => Promise<void>
  /** Signs a visitor in over the page, so what they have set up stays. */
  openSignIn: () => void
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    isLoaded: boolean
    account: Account | null
  }>({ isLoaded: false, account: null })
  const [signingIn, setSigningIn] = useState(false)
  /** Only the latest load may write, so a slow one cannot undo a newer one. */
  const latest = useRef(0)

  const refresh = useCallback(() => {
    const load = ++latest.current
    return loadAccount().then(
      (account) => {
        if (load === latest.current) setState({ isLoaded: true, account })
      },
      (error) => {
        console.error("Could not load the account", error)
        // Someone already signed in stays so through a dropped connection.
        if (load === latest.current) {
          setState((current) => ({ ...current, isLoaded: true }))
        }
      }
    )
  }, [])

  useEffect(() => {
    void refresh()
    // Another tab, or another app of the platform, may have signed out or
    // changed organization in the meantime.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [refresh])

  const openSignIn = useCallback(() => setSigningIn(true), [])
  const value = useMemo(
    () => ({ ...state, refresh, openSignIn }),
    [state, refresh, openSignIn]
  )

  return (
    <AuthContext value={value}>
      {children}
      <Dialog open={signingIn && !state.account} onOpenChange={setSigningIn}>
        <DialogContent className="gap-5 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Sign in</DialogTitle>
            <DialogDescription>
              Generations and uploads belong to your organization.
            </DialogDescription>
          </DialogHeader>
          <SignInForm />
        </DialogContent>
      </Dialog>
    </AuthContext>
  )
}

/** Who is signed in and which organization they are working in. */
export function useAuth() {
  const auth = use(AuthContext)
  if (!auth) throw new Error("useAuth needs an AuthProvider above it.")

  const { account, ...rest } = auth
  return {
    ...rest,
    isSignedIn: account !== null,
    user: account?.user ?? null,
    organizations: account?.organizations ?? [],
    orgId: account?.orgId ?? null,
  }
}
