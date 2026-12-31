"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ClapperboardIcon,
  EllipsisIcon,
  ImageIcon,
  MegaphoneIcon,
  PencilIcon,
  PlusIcon,
  ShoppingBagIcon,
  Trash2Icon,
  VideoIcon,
} from "lucide-react"

import { useAuth } from "@/components/auth/auth-provider"
import {
  DeleteElementDialog,
  ElementDialog,
} from "@/components/elements/element-dialogs"
import { LibraryTabs } from "@/components/library/library-tabs"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { openDraft, type FormKind } from "@/lib/draft"
import { useElements } from "@/lib/element-store"
import { fileUrl } from "@/lib/media"
import {
  ELEMENT_TYPES,
  getElementType,
  type ElementType,
  type StudioElement,
} from "@/lib/mentions"

const USES = [
  { kind: "image", label: "Make an image with it", icon: ImageIcon },
  { kind: "video", label: "Make a video with it", icon: VideoIcon },
  { kind: "cinema", label: "Shoot a cinema scene", icon: ClapperboardIcon },
] as const satisfies { kind: FormKind; label: string; icon: unknown }[]

function ElementTile({ element }: { element: StudioElement }) {
  const router = useRouter()
  const { orgId } = useAuth()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const use = (kind: FormKind) => () =>
    router.push(openDraft(kind, orgId, { prompt: `@${element.name} ` }))

  return (
    <li className="on-media relative aspect-square min-w-0 overflow-clip rounded-xl border bg-black">
      <button
        type="button"
        aria-label={`Edit @${element.name}`}
        onClick={() => setEditing(true)}
        className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {/* Served through a signed redirect, which the image optimizer cannot follow. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fileUrl(element.images[0])}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-linear-to-b from-transparent to-background/90 p-3 pt-10 text-left">
          <span className="truncate text-[13px]/4 font-semibold">
            @{element.name}
          </span>
          <span className="truncate text-[11px]/3.5 text-soft">
            {getElementType(element.type)?.name}
          </span>
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="secondary"
              size="icon"
              aria-label={`More for @${element.name}`}
              className="absolute top-2 right-2 rounded-md bg-background/60"
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            {USES.map((option) => (
              <DropdownMenuItem key={option.kind} onClick={use(option.kind)}>
                <option.icon />
                {option.label}
              </DropdownMenuItem>
            ))}
            {element.type === "product" && (
              <>
                <DropdownMenuItem onClick={use("product")}>
                  <ShoppingBagIcon />
                  Photograph it
                </DropdownMenuItem>
                <DropdownMenuItem onClick={use("marketing")}>
                  <MegaphoneIcon />
                  Make an ad for it
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <PencilIcon />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ElementDialog
        element={element}
        open={editing}
        onOpenChange={setEditing}
      />
      <DeleteElementDialog
        element={element}
        open={deleting}
        onOpenChange={setDeleting}
      />
    </li>
  )
}

/** The organization's characters, places and products. */
export function Elements() {
  const { isLoaded, isSignedIn, orgId, openSignIn } = useAuth()
  const elements = useElements()
  const [type, setType] = useState<ElementType | null>(null)
  const [creating, setCreating] = useState(false)
  const shown = elements?.filter((element) => !type || element.type === type)

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex min-h-full w-full max-w-page flex-col gap-4 px-4 pt-4 pb-8">
        <h1 className="sr-only">Elements</h1>
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <LibraryTabs />
          {orgId && (
            <Button onClick={() => setCreating(true)} className="font-semibold">
              <PlusIcon data-icon="inline-start" />
              New element
            </Button>
          )}
        </div>

        {isLoaded && !orgId ? (
          <Empty className="flex-1">
            <EmptyHeader>
              <EmptyTitle className="font-heading font-bold uppercase">
                The same face, place and product every time
              </EmptyTitle>
              <EmptyDescription>
                Save them once with a few pictures, then call them in any prompt
                with @.
              </EmptyDescription>
            </EmptyHeader>
            {!isSignedIn && <Button onClick={openSignIn}>Sign in</Button>}
          </Empty>
        ) : !elements || !shown ? (
          <div className="flex flex-1 items-center justify-center py-20">
            <Spinner className="size-7 text-muted-foreground" />
          </div>
        ) : elements.length === 0 ? (
          <Empty className="flex-1">
            <EmptyHeader>
              <EmptyTitle className="font-heading font-bold uppercase">
                Nothing saved yet
              </EmptyTitle>
              <EmptyDescription>
                Save a character, place or product with a few pictures. Type @
                and its name in a prompt, and it looks the same every time.
              </EmptyDescription>
            </EmptyHeader>
            <Button onClick={() => setCreating(true)}>New element</Button>
          </Empty>
        ) : (
          <>
            <ToggleGroup
              value={[type ?? "all"]}
              onValueChange={([next]) =>
                next && setType(getElementType(next)?.id ?? null)
              }
              spacing={1}
              aria-label="Type"
              className="rounded-[12px] bg-card p-1"
            >
              {[{ id: "all", plural: "All" }, ...ELEMENT_TYPES].map(
                (option) => (
                  <ToggleGroupItem
                    key={option.id}
                    value={option.id}
                    className="rounded-lg px-3 text-[13px] text-muted-foreground aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground"
                  >
                    {option.plural}
                  </ToggleGroupItem>
                )
              )}
            </ToggleGroup>
            {shown.length === 0 ? (
              <Empty className="flex-1">
                <EmptyHeader>
                  <EmptyTitle className="font-heading font-bold uppercase">
                    None of these yet
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] sm:gap-3">
                {shown.map((element) => (
                  <ElementTile key={element.id} element={element} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <ElementDialog open={creating} onOpenChange={setCreating} />
    </ScrollArea>
  )
}
