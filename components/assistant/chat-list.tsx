"use client"

import Link from "next/link"
import { ChevronDownIcon, PlusIcon } from "lucide-react"

import { NavLink } from "@/components/nav-link"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ASSISTANT_PATH } from "@/lib/assistant"
import { useChats } from "@/lib/chat-store"
import { cn } from "@/lib/utils"

/** The member's conversations: beside the open one, or a menu on phones. */
export function ChatList() {
  const chats = useChats()

  return (
    <>
      <aside className="flex w-65 shrink-0 flex-col gap-3 border-r py-4 pl-4 max-lg:hidden">
        <Link
          href={ASSISTANT_PATH}
          className={cn(buttonVariants({ variant: "secondary" }), "mr-4")}
        >
          <PlusIcon data-icon="inline-start" />
          New conversation
        </Link>
        <ScrollArea className="min-h-0 flex-1">
          <nav
            aria-label="Conversations"
            className="flex flex-col gap-0.5 pr-4"
          >
            {chats?.map(({ id, title }) => (
              <NavLink
                key={id}
                href={`${ASSISTANT_PATH}/${id}`}
                className="block w-56 truncate rounded-md px-2.5 py-2 text-[13px]/4.5 text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset data-active:bg-secondary data-active:text-foreground"
              >
                {title}
              </NavLink>
            ))}
            {chats?.length === 0 && (
              <p className="px-2.5 text-[13px]/4.75 text-faint">
                Your conversations are kept here.
              </p>
            )}
          </nav>
        </ScrollArea>
      </aside>

      <div className="flex items-center gap-2 border-b px-4 py-2 lg:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                disabled={!chats?.length}
                className="min-w-0 flex-1 justify-between"
              />
            }
          >
            Conversations
            <ChevronDownIcon data-icon="inline-end" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-80 w-72">
            {chats?.map(({ id, title }) => (
              <DropdownMenuItem
                key={id}
                render={<Link href={`${ASSISTANT_PATH}/${id}`} />}
              >
                <span className="truncate">{title}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Link
          href={ASSISTANT_PATH}
          aria-label="New conversation"
          className={buttonVariants({ variant: "secondary", size: "icon" })}
        >
          <PlusIcon />
        </Link>
      </div>
    </>
  )
}
