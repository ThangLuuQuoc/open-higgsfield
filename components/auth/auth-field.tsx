import { useId } from "react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** A labelled input, sized for the account forms. */
export function AuthField({
  label,
  action,
  ...props
}: React.ComponentProps<"input"> & {
  label: string
  /** Sits across from the label, such as a link for a forgotten password. */
  action?: React.ReactNode
}) {
  const id = useId()

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {action}
      </div>
      <Input id={id} required className="h-10 px-3" {...props} />
    </div>
  )
}
