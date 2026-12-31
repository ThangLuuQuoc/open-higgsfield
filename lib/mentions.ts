/** What an organization can keep and bring into a prompt by its name. */
export const ELEMENT_TYPES = [
  { id: "character", name: "Character", plural: "Characters" },
  { id: "place", name: "Place", plural: "Places" },
  { id: "product", name: "Product", plural: "Products" },
] as const

export type ElementType = (typeof ELEMENT_TYPES)[number]["id"]

/**
 * A character, place or product, called with `@Name`. A generation keeps the
 * ones it called as they were then, with its own copies of the pictures.
 */
export type StudioElement = {
  id: string
  type: ElementType
  name: string
  /** What the pictures do not say; may be empty. */
  description: string
  /** File keys of its pictures, the main one first. */
  images: string[]
  /** Which of the ready-made people it was, see `lib/cast.ts`. */
  cast?: string | null
  /** A character's voice, one of `VOICES`: the same in every shot. */
  voice?: string | null
}

export const ELEMENT_NAME_MAX = 30
export const ELEMENT_DESCRIPTION_MAX = 300
export const ELEMENT_MAX_IMAGES = 4

export function getElementType(id: unknown) {
  return ELEMENT_TYPES.find((type) => type.id === id)
}

/** The form a name is compared in: "@LAN" and "@lan" call the same one. */
export function handleOf(name: string) {
  return name.normalize("NFC").toLowerCase()
}

/** Letters of any language, their accents, digits and the underscore. */
const WORD = "\\p{L}\\p{M}\\p{N}_"
/** Ends on a word character, so "@Lan." and "@Lan-" both call Lan. */
const NAME = `[${WORD}](?:[${WORD}-]*[${WORD}])?`
/** An @ inside a word, as in an address, calls nothing. */
const MENTION = new RegExp(`(?<![${WORD}@-])@(${NAME})`, "gu")
const WHOLE_NAME = new RegExp(`^${NAME}$`, "u")
/** A mention still being typed, at the end of the text before the caret. */
const TYPING = new RegExp(`(?<![${WORD}@-])@([${WORD}-]*)$`, "u")

/** A name as it may be called: one word, with hyphens for the spaces. */
export function toName(text: string) {
  const name = text.normalize("NFC").trim().replace(/\s+/g, "-")
  return name.length <= ELEMENT_NAME_MAX && WHOLE_NAME.test(name) ? name : null
}

/** What has been typed after an @ so far, or null when none is being typed. */
export function typedMention(beforeCaret: string) {
  return TYPING.exec(beforeCaret)?.[1] ?? null
}

/** Passes every mention in a prompt through `change`. */
function replaceMentions(
  prompt: string,
  elements: StudioElement[],
  change: (element: StudioElement | undefined, written: string) => string
) {
  const byHandle = new Map(
    elements.map((element) => [handleOf(element.name), element])
  )
  return prompt.normalize("NFC").replace(MENTION, (_, written: string) => {
    // "@Lan-like" still calls Lan when nothing has the longer name.
    for (
      let name = written;
      name;
      name = name.slice(0, Math.max(0, name.lastIndexOf("-")))
    ) {
      const element = byHandle.get(handleOf(name))
      if (element) return change(element, name) + written.slice(name.length)
    }
    return change(undefined, written)
  })
}

/** The elements a prompt calls, in order, and the names it calls in vain. */
export function readMentions(prompt: string, elements: StudioElement[]) {
  const called = new Set<StudioElement>()
  const unknown = new Set<string>()
  replaceMentions(prompt, elements, (element, written) => {
    if (element) called.add(element)
    else unknown.add(written)
    return ""
  })
  return { called: [...called], unknown: [...unknown] }
}

/** The prompt as a model reads it: "Lan smiles" for "@lan smiles". */
export function spellOut(prompt: string, called: StudioElement[] = []) {
  if (called.length === 0) return prompt
  return replaceMentions(
    prompt,
    called,
    (element, written) => element?.name ?? `@${written}`
  )
}

/**
 * For a model that writes prompts of its own from one with names in it: they
 * have to be called there too, in every `part` that has them.
 */
export function castRule(called: StudioElement[], part: string) {
  if (called.length === 0) return ""
  const names = called
    .map(({ name, type }) => `@${name} (a ${type})`)
    .join(", ")
  return `\nThe video model has pictures of ${names}. Write each of those names exactly like that, with the @, in every ${part} it is in, and do not describe what it looks like.`
}

/**
 * Puts the @ back where a model wrote a called name without it, so that what
 * it wrote can be used as a prompt.
 */
export function recallNames(text: string, called: StudioElement[]) {
  if (called.length === 0) return text
  // The longest first, or "Lan_Anh" would be read as Lan.
  const names = called
    .map(({ name }) => name)
    .sort((one, other) => other.length - one.length)
  const bare = `(?<![${WORD}@-])(${names.join("|")})(?![${WORD}-])`
  return text.normalize("NFC").replace(new RegExp(bare, "gu"), "@$1")
}

/**
 * Shares out what room a model has for pictures: everybody's first one, then
 * everybody's second, until it is full.
 */
export function fitImages(called: StudioElement[], room: number) {
  const fitted = called.map((element) => ({
    ...element,
    images: [] as string[],
  }))
  for (let turn = 0; turn < ELEMENT_MAX_IMAGES; turn++) {
    called.forEach(({ images }, index) => {
      if (room > 0 && images[turn]) {
        fitted[index].images.push(images[turn])
        room--
      }
    })
  }
  return fitted
}

/** Every picture of the called elements, in the order models are given them. */
export function imagesOf(called: StudioElement[] = []) {
  return called.flatMap((element) => element.images)
}

const LIKENESS: Record<ElementType, string> = {
  character:
    "Keep the same face, hair, age and build, and the same clothes unless the scene says otherwise.",
  place: "Keep its layout, materials and colours.",
  product: "Keep its exact shape, colours, label and logo.",
}

const list = new Intl.ListFormat("en", { type: "conjunction" })

/**
 * Tells a model who and what is in the pictures of the called elements.
 * `tag` is how that model wants a picture pointed at, and `attached` how many
 * other pictures come before these.
 */
export function introduce(
  called: StudioElement[],
  tag: (position: number) => string,
  attached = 0
) {
  let position = attached
  const lines = called.map(({ type, name, description, images }) => {
    const tags = images.map(() => tag(++position))
    const known =
      description && ` ${name}: ${description.replace(/[^.!?]$/, "$&.")}`
    return `${name} is the ${type} in ${list.format(tags)}.${known} ${LIKENESS[type]}`
  })
  return [
    ...lines,
    "These pictures only show what each one looks like. Stage the scene as described, not as in the pictures.",
  ].join("\n")
}

/** For a model that rewrites a prompt before the pictures are added to it. */
export function keepNames(called: StudioElement[] = []) {
  if (called.length === 0) return ""
  const names = called.map(({ name, type }) => `${name} (a ${type})`)
  return ` The video model is shown pictures of ${list.format(names)}. Keep every one of those names, written exactly like that, and do not describe what they look like.`
}
