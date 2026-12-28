import { Suspense } from "react"
import Link from "next/link"

import { Logo } from "@/components/logo"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

/** The page around each account form: the logo over one card. */
export function AuthPage({
  title,
  description,
  footer,
  children,
}: {
  title: string
  description: string
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-6 px-4 py-10">
      <Link
        href="/"
        className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Logo />
      </Link>
      <Card className="w-full max-w-sm [--card-spacing:--spacing(6)]">
        <CardHeader>
          <CardTitle>
            <h1 className="font-heading text-lg font-bold">{title}</h1>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {/* The forms read the address, which is unknown while prerendering. */}
          <Suspense>{children}</Suspense>
        </CardContent>
        {footer && (
          <CardFooter className="justify-center gap-1 text-[13px] text-muted-foreground">
            {footer}
          </CardFooter>
        )}
      </Card>
    </main>
  )
}
