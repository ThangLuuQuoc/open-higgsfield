"use client"

import { useEffect, useState } from "react"

import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { refreshCredits } from "@/lib/credits-store"
import { PLANS, type PlanId } from "@/lib/plans"

type Row = {
  id: string
  name: string
  owner: string
  plan: PlanId | null
  balance: number
}

type Result = { organizations: Row[]; totalPages: number }

const NONE = "none"

const options: { value: string; label: string }[] = [
  { value: NONE, label: "No plan" },
  ...PLANS.map((plan) => ({
    value: plan.id as string,
    label: `${plan.name} · ${plan.credits.toLocaleString()} a month`,
  })),
]

async function read<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error ?? "Something went wrong.")
  return result as T
}

const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Something went wrong."

/** Every organization of the studio, with its plan to change. */
export function OrganizationPlans() {
  const { isLoaded, user, orgId: ownOrgId } = useAuth()
  const isSuperAdmin = user?.isSuperAdmin ?? false
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState({ search: "", page: 1 })
  const [result, setResult] = useState<Result | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isSuperAdmin) return
    let current = true
    const params = new URLSearchParams({
      search: query.search,
      page: String(query.page),
    })
    fetch(`/api/admin/plans?${params}`)
      .then((response) => read<Result>(response))
      .then((next) => {
        if (!current) return
        setResult(next)
        setError(null)
      })
      .catch((cause) => {
        if (current) setError(messageOf(cause))
      })
    return () => {
      current = false
    }
  }, [isSuperAdmin, query])

  async function change(orgId: string, value: string) {
    setSaving(orgId)
    setError(null)
    try {
      const saved = await read<Pick<Row, "plan" | "balance">>(
        await fetch("/api/admin/plans", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orgId, plan: value === NONE ? null : value }),
        })
      )
      setResult(
        (current) =>
          current && {
            ...current,
            organizations: current.organizations.map((row) =>
              row.id === orgId ? { ...row, ...saved } : row
            ),
          }
      )
      if (orgId === ownOrgId) void refreshCredits()
    } catch (cause) {
      setError(messageOf(cause))
    } finally {
      setSaving(null)
    }
  }

  if (isLoaded && !isSuperAdmin) {
    return (
      <p className="text-sm text-muted-foreground">
        Only a super-admin can change plans.
      </p>
    )
  }

  return (
    <>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          setQuery({ search: search.trim(), page: 1 })
        }}
        className="flex gap-2"
      >
        <Input
          type="search"
          aria-label="Search by organization or owner"
          placeholder="Organization or owner email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-9 max-w-80"
        />
        <Button type="submit" variant="secondary" size="lg" className="px-3.5">
          Search
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}

      {!result ? (
        !error && <Spinner className="size-6 text-muted-foreground" />
      ) : (
        <Card>
          <CardContent>
            {result.organizations.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                No organizations found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Organization</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead className="text-right">Credits left</TableHead>
                    <TableHead>Plan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.organizations.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-semibold">{row.name}</TableCell>
                      <TableCell className="text-soft">{row.owner}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.balance.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Select
                          items={options}
                          value={row.plan ?? NONE}
                          disabled={saving !== null}
                          onValueChange={(value) => {
                            if (value) void change(row.id, value)
                          }}
                        >
                          <SelectTrigger
                            aria-label={`Plan of ${row.name}`}
                            className="w-52"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent alignItemWithTrigger={false} align="start">
                            <SelectGroup>
                              {options.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {result && result.totalPages > 1 && (
        <div className="flex items-center justify-end gap-3 text-[13px] text-muted-foreground">
          Page {query.page} of {result.totalPages}
          <Button
            variant="secondary"
            disabled={query.page <= 1}
            onClick={() => setQuery({ ...query, page: query.page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={query.page >= result.totalPages}
            onClick={() => setQuery({ ...query, page: query.page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </>
  )
}
