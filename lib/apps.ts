import type { DraftSettings, FormKind } from "@/lib/draft"

export type AppCategory = "cinema" | "ads" | "retouch"

export const APP_CATEGORIES: readonly { id: AppCategory | "all"; label: string }[] = [
  { id: "all", label: "All apps" },
  { id: "cinema", label: "Cinema & Motion" },
  { id: "ads", label: "Ads & Talking" },
  { id: "retouch", label: "Transform & Retouch" },
]

export type OneTapApp<Kind extends FormKind = FormKind> = {
  slug: string
  name: string
  description: string
  category: AppCategory
  badge: string
  image: string
  kind: Kind
  settings: DraftSettings<Kind>
  featured?: boolean
}

function app<Kind extends FormKind>(entry: OneTapApp<Kind>): OneTapApp<Kind> {
  return entry
}

/**
 * Curated one-tap templates. Every app pre-fills an existing form via
 * `openDraft` — no new generation kinds are added.
 */
export const ONE_TAP_APPS: readonly OneTapApp[] = [
  // ---- Cinema & Motion ----
  app({
    slug: "bullet-time",
    name: "Bullet Time",
    description: "Freeze the peak of action while the camera sweeps around in slow motion",
    category: "cinema",
    badge: "Video",
    image: "/art/presets/bullet-time.jpg",
    kind: "video",
    featured: true,
    settings: {
      preset: "bullet-time",
      aspectRatio: "16:9",
      duration: 5,
      prompt:
        "A runner leaps across a rain-slicked rooftop at night as water droplets hang frozen in midair.",
    },
  }),
  app({
    slug: "fpv-flythrough",
    name: "FPV Flythrough",
    description: "Fast, low banking drone flight gliding straight through the scene",
    category: "cinema",
    badge: "Video",
    image: "/art/presets/fpv-drone.jpg",
    kind: "video",
    featured: true,
    settings: {
      preset: "fpv-drone",
      aspectRatio: "16:9",
      duration: 5,
      prompt:
        "Weave rapidly through glowing neon alleyways and rise above a bustling night market.",
    },
  }),
  app({
    slug: "crash-zoom",
    name: "Crash Zoom",
    description: "Sudden high-energy zoom snapping straight into a tight close-up",
    category: "cinema",
    badge: "Video",
    image: "/art/presets/crash-zoom.jpg",
    kind: "video",
    settings: {
      preset: "crash-zoom",
      aspectRatio: "9:16",
      duration: 5,
      prompt:
        "A chef drops a blazing pan onto the counter and looks straight into the lens.",
    },
  }),
  app({
    slug: "noir-35mm",
    name: "Noir 35mm Scene",
    description: "Hard contrast, anamorphic flares and a slow push-in on 35mm film",
    category: "cinema",
    badge: "Cinema",
    image: "/art/studios/genres/noir.jpg",
    kind: "cinema",
    featured: true,
    settings: {
      genre: "noir",
      camera: "35mm",
      lens: "anamorphic",
      movement: "push-in",
      lighting: "window",
      aspectRatio: "16:9",
      prompt:
        "A detective stands by a Venetian-blind window watching rain streak down the glass.",
    },
  }),

  // ---- Ads & Talking ----
  app({
    slug: "ugc-review",
    name: "UGC Product Review",
    description: "Handheld creator-to-camera product video built for vertical feeds",
    category: "ads",
    badge: "Marketing",
    image: "/art/studios/formats/ugc.jpg",
    kind: "marketing",
    featured: true,
    settings: {
      format: "ugc",
      aspectRatio: "9:16",
      duration: 10,
      prompt:
        "Casual morning routine at home: hold the product up to the camera, show its texture, and share a genuine first impression.",
    },
  }),
  app({
    slug: "hyper-motion-ad",
    name: "Hyper-Motion Ad",
    description: "Whip orbits, splashes and bold commercial energy around your product",
    category: "ads",
    badge: "Marketing",
    image: "/art/studios/formats/hyper-motion.jpg",
    kind: "marketing",
    settings: {
      format: "hyper-motion",
      aspectRatio: "9:16",
      duration: 10,
      prompt:
        "High-energy studio commercial with crisp reflections, dynamic orbit and dramatic hero reveal.",
    },
  }),
  app({
    slug: "talking-portrait",
    name: "Talking Portrait",
    description: "Make any face speak your script with natural blinking and lip sync",
    category: "ads",
    badge: "Lipsync",
    image: "/art/studios/genres/drama.jpg",
    kind: "lipsync",
    featured: true,
    settings: {
      voice: "auto",
      delivery: "natural",
      aspectRatio: "9:16",
      duration: 8,
    },
  }),

  app({
    slug: "product-photoshoot",
    name: "Product Photoshoot",
    description: "Turn a phone photo of your product into a lit studio shot",
    category: "ads",
    badge: "Product",
    image: "/art/studios/formats/product-shot.jpg",
    kind: "product",
    settings: { mode: "photo", scene: "marble" },
  }),
  app({
    slug: "virtual-try-on",
    name: "Virtual Try-On",
    description: "Put clothes, a bag or glasses on a ready-made person",
    category: "ads",
    badge: "Product",
    image: "/art/cast/yuna.jpg",
    kind: "product",
    settings: { mode: "try-on" },
  }),
  app({
    slug: "product-host",
    name: "Product Host",
    description: "A person holds your product up, then talks about it",
    category: "ads",
    badge: "Product",
    image: "/art/cast/linh.jpg",
    kind: "product",
    settings: { mode: "avatar" },
  }),

  // ---- Transform & Retouch ----
  app({
    slug: "swap-person",
    name: "Swap Character",
    description: "Put someone else into the shot while keeping pose, place and framing",
    category: "retouch",
    badge: "Edit",
    image: "/art/modes/swap.jpg",
    kind: "image-retouch",
    featured: true,
    settings: {
      tool: "person",
    },
  }),
  app({
    slug: "golden-hour-relight",
    name: "Golden Hour Relight",
    description: "Bathe any photo in warm low sunset light and long soft shadows",
    category: "retouch",
    badge: "Edit",
    image: "/art/explore/frame.jpg",
    kind: "image-retouch",
    settings: {
      tool: "relight",
      light: "golden",
    },
  }),
  app({
    slug: "neon-night-relight",
    name: "Neon Night Relight",
    description: "Transform the mood into magenta and cyan neon night reflections",
    category: "retouch",
    badge: "Edit",
    image: "/art/presets/360-orbit.jpg",
    kind: "image-retouch",
    settings: {
      tool: "relight",
      light: "neon",
    },
  }),
  app({
    slug: "studio-background",
    name: "Background Swap",
    description: "Keep your subject sharp in front and move them to a brand-new set",
    category: "retouch",
    badge: "Edit",
    image: "/art/studios/formats/product-shot.jpg",
    kind: "image-retouch",
    settings: {
      tool: "background",
    },
  }),
  app({
    slug: "motion-transfer",
    name: "Motion Transfer",
    description: "Keep a reference clip's choreography and timing with a new cast and look",
    category: "retouch",
    badge: "Video Edit",
    image: "/art/modes/motion.jpg",
    kind: "video-edit",
    settings: {
      mode: "motion",
    },
  }),
]

export const FEATURED_APPS = ONE_TAP_APPS.filter((entry) => entry.featured)
