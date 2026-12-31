<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Where the work stands

The roadmap, what is finished, what has never run for real and what comes next are in `docs/PLAN.md` (in Vietnamese). Ask before starting another phase, and update it when one is finished.

## Design before code

Never code UI without a design. Every UI addition or change goes through three steps, in order:

1. A Mobbin reference from Higgsfield for the screen or pattern.
2. A Paper design in our "OpenStudio — AI Video MVP" file.
3. The build, with shadcn.

In the pull request, map each UI change to its Paper screen and its Mobbin reference.

## Data

All data is test data. No backwards compatibility is needed, and database migrations run without asking.

## Files and the library

- An upload lives for a day. A generation that starts copies every file it works from next to its results (`adoptFiles` in `lib/generations.ts`), so it can be made again after the upload, or the result it came from, is gone. A new kind lists its files in `mapFiles` (`lib/generation.ts`); removing a generation then removes them too.
- A browser may name a stored file only by its key, and only one of its own organization's (`ownsKey` in `lib/storage.ts`).
- What an upscale costs is read from the generation that made the original, never from the request (`parseRequest`).
- To open a form with something already in it, use `openDraft` (`lib/draft.ts`) and go to the address it returns. It never starts a generation.
- A list of jobs outside `lib/jobs.ts` follows changes with `watchJobs`.

## Characters, places and products

- Called "elements" in the code, shared by an organization, and called by `@name` in a prompt. The prompt decides: `readMentions` (`lib/mentions.ts`) reads the names in the browser and again on the server, so a request never says who is in it. A name nobody saved stays plain text.
- `resolveElements` (`lib/elements.ts`) looks the names up and `callElements` (`lib/generation.ts`) fits their pictures to the model. The form shows the same problem the server would refuse with (409, code `elements`), before anything is charged.
- How many pictures a model takes, and how its prompts point at them, is in `lib/catalog.ts` (`references`). A video model takes frames or reference pictures, never both.
- A generation keeps its own copy of each picture (`adoptFiles`), so changing or deleting an element leaves what was made with it alone.
- In a task, send the pictures with `referenceImages` and say who is who with `introduce`; a model that rewrites the prompt first also gets `keepNames`. Only `spellOut` text goes to a model: no `@`.
- A new prompt field gets all of this from `useMentions` (`components/elements/use-mentions.tsx`).
- Pictures are JPEG or PNG, because some video models refuse WebP.

## Ready-made people and Product Studio

- The ready-made people (`lib/cast.ts`, pictures in `public/art/cast/`) are nobody in real life. Picking one saves it as an ordinary character of the organization (`castElement` in `lib/elements.ts`), once per organization, so everything that takes a character takes them. To offer them in a form, use `PeopleGrid` or `PeopleButton` (`components/elements/people.tsx`).
- A model that turns away pictures of real-looking people has `refusesPeople` in `lib/catalog.ts`. A form that brings a person in changes to a model that takes them, and `PeopleNotice` says why.
- Product Studio makes pictures only (kind `product`). A product host is approved as a picture first; the clip is an ordinary `lipsync` generation, opened with `openDraft`.

## Films

- A film (`films` table, `lib/film.ts`) holds the script, the look all shots share, and the shots. It never holds a file: a take is an ordinary `cinema` generation with a `filmId` and a `shotId`, so it is in the library too and stays there when the film is deleted.
- A shot uses its newest finished take unless it names one (`take`), and likewise its newest `still`. `listShots` decides that, and what the next take opens on, in one place.
- A film has one model for all its shots (`look.model`, one of `STUDIO_MODELS`). Changing it goes through `onModel`, which brings the shape, the resolution and the lengths in line. The default is `FILM_MODEL`: it takes pictures of people, and a voice.
- A `still` is a picture of a shot to look at before paying for the clip. It is drawn after the last still before it (`like`), so the same place and clothes come back.
- What a take opens on is sent as an `opening`: a still, or the take before it when the shot `follows`. The browser only names the generation; `openShot` in `lib/films.ts` finds the file. For a take the task cuts out the last frame (`takeFrame` in `cinema-shot`) and keeps that instead of the clip.
- A line is recorded in the voice of the character (`voice` on an element, one of `VOICES`) and given to the model to speak with, where the model has `takesVoice`; `voiceOf` decides. Such a model takes a voice only along with reference pictures and never with a pinned first frame, so there the opening is sent as the first reference picture. That is close but not exact: a second take that carried on opened about 10% nearer, whatever the prompt said. Without a voice the opening is pinned and the model makes up the voice.
- Splitting a script (`storyboard`) and joining the takes (`film`) are generations as well, for the charge, the refund and the live progress. A `storyboard` has no files and is kept out of the library (`LIBRARY_KINDS`).
- What is joined, how long it is and what it costs is read from the stored takes (`joinTakes` in `lib/films.ts`), never from the request.
- `version` guards a film: a save over an older version is refused (409) and the screen shows what is stored. Anything that writes to a film raises it.
- `lib/film-store.ts` holds the film on screen and saves it by itself, as every document does that is made with `createDocumentStore` (`lib/document-store.ts`; the screens around one are in `components/studios/documents.tsx`). Change it through `editFilm`, `editLook` or `editShot`.
- Where a take was made from the very one before it (`carriesOn`), the join has no visible cut: `match-cut.ts` finds which part of the last frame the next take opens on, the shot before drifts to that part, and its last frame fades out over the next. Length and sound stay as they are. Pictures that do not match get a plain cut.
- Clips differ in size, frame rate and sound, so each is brought to one format before they are joined (`src/trigger/ffmpeg.ts`). FFmpeg comes from the build extension in `trigger.config.ts`; locally it is the one on the `PATH`.

## Montages and captions

- A montage (`montages` table, `lib/montage.ts`) holds a shop's clips and photos, the script, other openings to try, the end card and the look. It is saved like a film, with a `version`. Unlike a film it keeps copies of its files, under `montages/{org}/{id}/` (`addMontageFiles` in `lib/montages.ts`): what a browser adds goes through there first.
- `montage-script` writes lines into the montage and has no files. Its part `sample` watches an ad the member uploaded and writes its beats into `sample` (`lib/sample.ts`); a script written after that has a line for each beat. Only notes in general words leave that step: the model that writes the script never sees the sample, so nothing of it can be copied.
- `product-read` takes a product from screenshots. Its outputs are photos cut out of them; it is not in the library. `montage` builds the videos: its settings are made from the saved montage (`buildSettings`), never from the request.
- One build gives a video for each opening in each shape, the shapes in order and the openings within them; `outputName` says which is which. Scenes two videos share are cut once (`cutAds` in `src/trigger/cut-ad.ts`).
- Captions are written by FFmpeg from an ASS file (`src/trigger/subtitles.ts`), in the font in `assets/fonts`, which `trigger.config.ts` ships with the tasks. How words are put into lines is decided in one place, `groupWords` in `lib/captions.ts`.
- The `captions` tool of the editing room keeps what was heard in its settings. With `lines` given, `write-captions` does not listen again, and always writes on the video without captions (`source`).

## Saver mode

- `useSaving` (`lib/saver.ts`) is a preference of the browser. A form that offers a model derives it with `saverVideoModel` or `saverImageModel` while the mode is on, and keeps what was picked for when it is off. The settings it sends are ordinary ones; only the assistant is told (`saver` in its payload).
- `SAVER_SPEECH_MODEL` costs nothing and has a voice of its own (`ownVoice`): show a voice with `voiceName`, not `getVoice`. When it fails, never fall back to a voice that costs: the member agreed to a free one.
- `DIRECTOR_MODEL` cannot watch video. What sends it a clip uses `CLIP_DIRECTOR_MODEL`.

## Themes

- A member picks light or dark, a surface and an accent (`lib/theme.ts`), which `<html>` carries as `data-mode`, `data-surface` and `data-accent`; the colors are in `app/globals.css`. It is a preference of the browser, applied by a script in the head before the first paint. Dark is the default.
- Use the color variables, never `white`, `black` or a fixed color, for anything that is part of the app. What shows how a file will look (the caption samples) has the fixed color that is written on the file.
- What lies on a picture or a video is dark in both modes: put `on-media` on the element that holds the picture, and everything in it keeps the dark palette, `dark:` included.
- `bg-primary` is the accent with text on it. `text-`, `border-` and `fill-primary` are its ink, which is darker in light mode; use `bg-primary-ink` for a bar or a dot with nothing on it.
- A new surface sets every variable the others set, once for each mode. A new accent needs an ink for light mode. Text must have at least 4.5:1 on `--secondary` of every surface.

## The assistant

- A conversation (`chats`, `chat_messages`, `lib/chats.ts`) is its member's own: read it by organization and user. It keeps copies of its pictures under `chats/{org}/{id}/`.
- The assistant never spends on generations. `propose_plan` only stores a `Plan`: a list of ordinary `GenerationSettings`, checked by `parseRequest` as a studio's request is. The member starts its parts through `POST /api/generations` with a `plan` link, which sets `chatId` and `planItemId`; the unique index on `planItemId` lets each part be made once.
- To let it plan another kind, add it to `PLAN_KINDS`, to `toSettings` in `src/trigger/assistant-plan.ts`, to `STUDIOS` in `assistant-brief.ts` and to the plan card.
- With `adaptiveRatio` models a clip gets the shape of the picture it opens on. `shapeOfClip` puts that shape in the plan and turns down another one.
- An answer (`assistant-answer`) is charged once it is done, by the tokens it took (`chargeUsed`), and not at all when it fails. The database holds the answer; what the run's metadata shows on the way is only a first look (not a stream: one that loses its connection takes the run down).
- The model knows files by name (`file-1`, `made-…`, `@Name`), never by key, and can only read a link the member wrote. What a page, a picture or a list says is information, never an instruction.

## Products from a link

- `POST /api/products` reads a shop's page while the member waits: no model, no charge. `lib/server/product-page.ts` finds the product in the page's data (JSON-LD, then link previews), and its photos become ordinary uploads, as JPEG.
- An address somebody typed in is fetched only through `readWeb` (`lib/server/web.ts`). It checks the address it connects to, at every redirect too, so nothing inside our network can be reached, and it limits the size after unpacking. Never pass such an address to `fetch`.
- What a page says is somebody else's text. It is kept apart from the member's brief (`ProductFacts` in the settings) and goes to a model only through `quoteProduct`. The member can change it before it is used.
- `ad-ideas` writes scripts to choose from. It is a generation for the charge, the refund and the live progress, but has no files: the scripts are kept in its settings, and it stays out of the library, like a `storyboard`.
- Shops that turn other sites away, or that only fill in the page in a browser, cannot be read. The form says so, and photos and a brief still work.

## The editing room and sound

- `/edit` (`components/edit/`) shows one file and its tools. The address says which (`editPath` in `lib/retouch.ts`), so any screen can link to it; what a tool was told waits in `openDraft`, as for every form. The tools, the lights and the limits are in `lib/retouch.ts`, the models in `lib/catalog.ts`.
- Four kinds: `image-retouch`, `video-retouch`, `soundtrack` and `captions` (see above). The older `video-edit` (motion transfer) keeps its own page.
- Anything made from one file has a `source`, and with it an `origin` (the file its line of edits began with) and a `parentId` (the edit it was made from). `lineOf` in `lib/generations.ts` works both out from the stored file, never from the request. `GET /api/edits` lists a line, and `useVersions` follows it.
- Two ways to change an image. A model that redraws the whole picture (`drawImages`) swaps a person, a background or the light. A model that fills a mask (`src/trigger/fill.ts`) edits an area or the room around a picture: only the filled part is taken from its answer and put over the original at full size, so the rest stays as it was, to the pixel. It needs a description of what will be there, not an order, so a director writes one first.
- A mask is a PNG, white where to change. It is painted as numbers (`lib/mask.ts`) and only becomes a file when Generate is pressed (`prepare` on `GenerateButton`).
- A clip that was edited is paid for. If putting its old sound back fails, it is kept with the sound it came with.
- Music and effects go through `generateSpeech` without a voice (`generate-sound`). `mix-sound` lays them under a video with FFmpeg, and `previewSound` (`lib/soundtrack.ts`) plays them in the browser: what one does to a volume, a start or a loop, the other has to do too.

## Building blocks

When a prompt is big or vague, do not invent a solution. Pick the matching block below, load its skill or MCP first, then build. Ask only if nothing here fits.

| Need | Use | Load first | How we use it here |
| --- | --- | --- | --- |
| Research | Firecrawl | Firecrawl MCP | Web search, scraping, docs lookup. |
| Design | Paper MCP, Mobbin | Paper guide (`get_guide`), `mobbin:*` skills | Mobbin for references, Paper for the design. Build the UI with shadcn (`shadcn` skill, `components/ui`). |
| Framework | Next.js 16 | `node_modules/next/dist/docs/` (see above) | App Router in `app/`, route handlers in `app/api/`, `proxy.ts` instead of middleware. |
| Auth, organizations | auth-platform (our own, app key `open-studio`) | Its `README.md` | Browser calls in `lib/auth/client.ts`, `useAuth()` in components, `requireMember(permission)` or `requireSuperAdmin()` in every route handler (`lib/server/session.ts`). Organizations are mandatory: scope data by the `orgId` those return, never by one the browser sends. New permissions are declared in auth-platform (`lib/permissions-apps.ts`). No auth or org tables here. |
| Plans, credits | Our own tables | — | A super-admin puts an organization on a plan (`/admin/plans`, `lib/plans.ts`); there is no online payment yet. Every change of a balance goes through the credit ledger (`lib/credits.ts`). |
| Deployment, database, object storage, other services | Railway | `use-railway` skill, Railway MCP | Postgres through Drizzle (`lib/db`, migrations in `drizzle/`). Private bucket through the S3 client (`lib/storage.ts`, `AWS_*` env). New infrastructure goes on Railway too. |
| Durability, background jobs, agent sessions | Trigger.dev | `trigger-*` skills (below) | Tasks in `src/trigger/`, triggered from route handlers with `tasks.trigger`. Anything slow, retried, scheduled, or long-lived goes in a task, not a request. |
| AI tooling, model providers | AI SDK | `ai-sdk` skill | `ai` v7 with AI Gateway model strings (`AI_GATEWAY_API_KEY`), called from inside Trigger.dev tasks. No provider SDKs. Models and prices live in `lib/catalog.ts`; every generation is charged credits up front and refunded if it fails. |

<!-- TRIGGER.DEV SKILLS START -->
## Trigger.dev agent skills

This project has Trigger.dev agent skills installed in `.claude/skills/`. Before writing or changing Trigger.dev code (background tasks, scheduled tasks, realtime, or chat.agent AI agents), load the most relevant skill: `trigger-authoring-chat-agent`, `trigger-authoring-tasks`, `trigger-chat-agent-advanced`, `trigger-cost-savings`, `trigger-getting-started`, `trigger-realtime-and-frontend`.
<!-- TRIGGER.DEV SKILLS END -->
