export { cn } from "cn"

/** Keeps a setting where it is still on offer, else takes the first option. */
export function keep<T>(options: readonly T[], current: T | undefined): T {
  return options.includes(current as T) ? (current as T) : options[0]
}
