import { Parser, type Handler } from "htmlparser2"

import { PRODUCT_ABOUT_MAX, PRODUCT_NAME_MAX } from "@/lib/product"

/** What a product page says about the product. */
export type ProductPage = {
  name: string
  about: string
  /** Addresses of its photos, the main one first. */
  photos: string[]
}

type Json = Record<string, unknown>

/** Tags inside tags, as browsers limit them too: every level costs time. */
const DEPTH_MAX = 512
/** The longest piece of HTML that is turned into text. */
const TEXT_MAX = 50_000
/** How many of the addresses a page lists are looked at. */
const LISTED_MAX = 200

/** Reads HTML to its end, or to where it stops looking like a real page. */
function parse(html: string, handler: Partial<Handler>) {
  let depth = 0
  const parser = new Parser({
    ...handler,
    onopentagname: (name) => {
      if (++depth > DEPTH_MAX) parser.pause()
      handler.onopentagname?.(name)
    },
    onclosetag: (name, implied) => {
      depth--
      handler.onclosetag?.(name, implied)
    },
  })
  parser.end(html)
}

const HIDDEN = new Set(["script", "style", "noscript", "template"])

/** The text of a piece of HTML, or of text that may have some in it. */
function toText(html: unknown, escaped = true): string {
  if (typeof html !== "string") return ""
  let text = ""
  let hidden = 0
  parse(html.slice(0, TEXT_MAX), {
    onopentagname: (name) => {
      if (HIDDEN.has(name)) hidden++
      // Words of neighbouring blocks do not run into each other.
      text += /^(br|p|div|li|h\d|tr|td)$/.test(name) ? " " : ""
    },
    ontext: (part) => {
      if (!hidden) text += part
    },
    onclosetag: (name) => {
      if (HIDDEN.has(name)) hidden--
    },
  })
  // Shops escape their HTML once more on the way into the page's data.
  if (escaped && /<\/?[a-z][^<>]*>/i.test(text)) return toText(text, false)
  return text.replace(/\s+/g, " ").trim()
}

/** Cuts text between two words. */
function clip(text: string, max: number) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.8)).trimEnd()
}

function toList(value: unknown): unknown[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

/** The page's data for search engines. Shops leave line breaks in the text. */
function parseData(script: string): unknown {
  for (const text of [script, script.replace(/[\u0000-\u001f]+/g, " ")]) {
    try {
      return JSON.parse(text)
    } catch {
      // The next one may do.
    }
  }
  return null
}

/** The first product in the page's data: https://schema.org/Product */
function findProduct(value: unknown, depth = 0): Json | null {
  if (depth > 6) return null
  for (const node of toList(value)) {
    if (typeof node !== "object" || node === null) continue
    if (Array.isArray(node)) {
      const inside = findProduct(node, depth + 1)
      if (inside) return inside
      continue
    }
    const { "@type": type, "@graph": graph, mainEntity } = node as Json
    const isProduct = toList(type).some(
      (name) =>
        typeof name === "string" && /(^|\/)\w*Product(Group|Model)?$/.test(name)
    )
    if (isProduct) return node as Json
    const inside =
      findProduct(graph, depth + 1) ?? findProduct(mainEntity, depth + 1)
    if (inside) return inside
  }
  return null
}

/** An image is an address, or an object that has one, or a list of either. */
function readImages(value: unknown, depth = 0): string[] {
  if (depth > 3) return []
  return toList(value).flatMap((image) => {
    if (typeof image === "string") return [image]
    if (typeof image !== "object" || image === null) return []
    const { contentUrl, url } = image as Json
    return readImages(contentUrl ?? url, depth + 1)
  })
}

/** "Sneaker | Shop" without the shop. */
function dropSite(title: string, site: string) {
  if (!site || !title.toLowerCase().endsWith(site.toLowerCase())) return title
  const rest = title.slice(0, -site.length)
  return rest.replace(/\s*[|\-–—:·]\s*$/, "") || title
}

/** The same photo in another size, as shops name them, counts once. */
function photoId({ pathname, search }: URL) {
  const file = pathname.replace(/[_-]\d{2,4}x(\d{2,4})?(?=[_.@-]|$)/g, "")
  // What follows a file's name is its size or version; elsewhere it may be
  // all that tells two photos apart.
  return /\.\w{3,4}$/.test(file) ? file : file + search
}

/**
 * Reads what a page says about its product, from the data it carries for
 * search engines and link previews. Null when it has none.
 */
export function readProductPage(
  html: string,
  address: URL
): ProductPage | null {
  const meta = new Map<string, string[]>()
  const data: string[] = []
  const pictures: { src: string; alt: string }[] = []
  let title = ""
  let base = address
  let inside: "title" | "data" | null = null

  const note = (key: string, value: string) => {
    const known = meta.get(key)
    if (known) known.push(value)
    else meta.set(key, [value])
  }

  parse(html, {
    onopentag: (tag, attributes) => {
      const { content, property, name, itemprop, href } = attributes
      if (tag === "meta" && content) {
        note((property ?? name ?? itemprop ?? "").toLowerCase(), content)
      } else if (tag === "link" && itemprop === "image" && href) {
        note("image", href)
      } else if (tag === "base" && href && URL.canParse(href, address)) {
        base = new URL(href, address)
      } else if (tag === "title" && !title) {
        inside = "title"
      } else if (
        tag === "script" &&
        attributes.type?.toLowerCase().startsWith("application/ld+json")
      ) {
        inside = "data"
        data.push("")
      } else if (tag === "img") {
        // Pictures further down are often only loaded once they are scrolled to.
        const src =
          attributes["data-src"] ??
          attributes["data-original"] ??
          attributes.src
        if (src) pictures.push({ src, alt: attributes.alt ?? "" })
      }
    },
    ontext: (text) => {
      if (inside === "title") title += text
      if (inside === "data") data[data.length - 1] += text
    },
    onclosetag: (tag) => {
      if (tag === "title" || tag === "script") inside = null
    },
  })

  const first = (...keys: string[]) =>
    keys.map((key) => toText(meta.get(key)?.[0])).find(Boolean) ?? ""
  const all = (...keys: string[]) => keys.flatMap((key) => meta.get(key) ?? [])

  const product = findProduct(data.map(parseData)) ?? {}
  const name = clip(
    toText(product.name) ||
      dropSite(first("og:title", "twitter:title"), first("og:site_name")) ||
      dropSite(toText(title), first("og:site_name")),
    PRODUCT_NAME_MAX
  )

  const [brand] = toList(product.brand).map((brand) =>
    toText(typeof brand === "object" ? (brand as Json | null)?.name : brand)
  )
  const description =
    toText(product.description) ||
    first("og:description", "description", "twitter:description")
  const brandLine =
    brand &&
    !`${name} ${description}`.toLowerCase().includes(brand.toLowerCase())
      ? `Brand: ${brand}. `
      : ""
  const about =
    brandLine + clip(description, PRODUCT_ABOUT_MAX - brandLine.length)

  const [variant] = toList(product.hasVariant) as Json[]
  const listed = [
    ...readImages(product.image),
    ...readImages(variant?.image),
    ...all("og:image:secure_url", "og:image", "og:image:url"),
    ...all("twitter:image", "twitter:image:src", "image"),
    // Photos of the gallery are described with the name of the product.
    ...pictures.flatMap(({ src, alt }) =>
      name.length > 3 && alt.toLowerCase().includes(name.toLowerCase())
        ? [src]
        : []
    ),
  ]
  const photos = new Map<string, string>()
  for (const src of listed.slice(0, LISTED_MAX)) {
    if (!URL.canParse(src.trim(), base)) continue
    const url = new URL(src.trim(), base)
    if (url.protocol !== "https:" && url.protocol !== "http:") continue
    if (/\.(svg|gif)$/i.test(url.pathname)) continue
    if (!photos.has(photoId(url))) photos.set(photoId(url), url.href)
  }

  // A title alone is any page, such as one that asks whether you are a robot.
  if (!name || (!product.name && !about && photos.size === 0)) return null
  return { name, about, photos: [...photos.values()] }
}
