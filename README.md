<div align="center">

<img src="docs/logo.svg" alt="OpenStudio logo" width="104" height="104" />

# OpenStudio

### An open-source alternative to Higgsfield

Direct a scene, make a portrait talk or turn a product photo into a video ad.

[![Open the design in Paper](https://img.shields.io/badge/Open_the_design_in_Paper-D2FF32?style=for-the-badge)](https://app.paper.design/file/01M9VETDNEHEXA82T2TWYDW69P/Pa3)
[![Watch the full tutorial on YouTube](https://img.shields.io/badge/Watch_the_full_tutorial-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/GOfzciFuyzE)

[![OpenStudio showing Cinema, Marketing and Lipsync studios](docs/openstudio.jpg)](https://youtu.be/GOfzciFuyzE)

**Tutorial sponsors**

[![Trigger.dev](https://img.shields.io/badge/Trigger.dev-121317?style=for-the-badge&labelColor=121317&color=41FF54)](https://cwa.run/trigger-3)
[![Greptile](https://img.shields.io/badge/Greptile-0B0B0B?style=for-the-badge)](https://cwa.run/greptile)
[![Firecrawl](https://img.shields.io/badge/Firecrawl-FF4C00?style=for-the-badge)](https://cwa.run/firecrawl)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://cwa.run/clerk)
[![Sentry](https://img.shields.io/badge/Sentry-362D59?style=for-the-badge&logo=sentry&logoColor=white)](https://cwa.run/sentry)
[![Railway](https://img.shields.io/badge/Railway-0B0D0E?style=for-the-badge&logo=railway&logoColor=white)](https://cwa.run/railway)

<sub>I may earn referral rewards through the Railway link.</sub>

</div>

## 🎨 Follow along in Paper

I built OpenStudio with Claude Code, starting with the screens in [this Paper file](https://app.paper.design/file/01M9VETDNEHEXA82T2TWYDW69P/Pa3). This repo is the finished app. If you're building along with me, duplicate the file from **00 Start here** and copy the screens as you reach each chapter.

| In the tutorial | In Paper |
| --- | --- |
| [**03:09**](https://youtu.be/GOfzciFuyzE?t=189) · Design | **01** · Initial design |
| [**1:12:17**](https://youtu.be/GOfzciFuyzE?t=4337) · Adding studios | **02** · The big prompt → **03** · Studios & final updates |
| Whenever you need the images | **04** · Artwork |

## ✨ Features

- 🎬 **Cinema Studio** — Pick a genre, camera, lens and camera move for your shot.
- 🎞️ **Films** — Paste a script, have it split into shots, film each one until you like it and join them into one video.
- 🎙️ **Lipsync Studio** — Pair a portrait with speech to make a talking video.
- 📦 **Marketing Studio** — Paste a link to a product or add photos of it, get a few scripts to choose from, and pick an ad format.
- ✂️ **Editing room** — Open an image or a clip and swap the person, change the background or the light, or give it another shape. On an image you can also paint over the part to change. Every edit is a new version next to the original.
- 🎵 **Music and sound effects** — Make them from a description, then lay them and your voiceovers under any video or film.
- 🎥 **Motion transfer** — Give the motion of a clip to somebody else, or swap an object in it.
- 🖼️ **Image and audio generation** — Generate stills and voiceovers in the same workspace.
- 🧑‍🎤 **Characters, places and products** — Save them once with a few pictures, then type `@name` in any image, video, cinema or ad prompt to bring them in looking the same.
- 📚 **Library** — Search everything your organization has made, mark favorites and sort it into folders.
- 🔁 **Build on a result** — Turn an image into a video, use it as a reference, edit a clip, or open the form that made it, filled in again.
- 🔍 **Upscaling** — Bring an image to about 4K, or a clip to 1080p or 4K, with Topaz.
- 👥 **Team credits** — Share a balance across an organization and refund failed generations automatically.

## 🧱 Built with

| Tool | How I used it |
| --- | --- |
| Next.js 16 and React 19 | The studio interface and API routes |
| AI SDK and AI Gateway | [Models and credit costs](lib/catalog.ts) for each generation |
| [Trigger.dev](https://cwa.run/trigger-3) | [Background jobs](src/trigger/) that keep running when you close the tab |
| auth-platform | [Sign-in, organizations and permissions](lib/auth/), shared with our other apps |
| Plans and credits | [Plans](lib/plans.ts) a super-admin gives an organization, backed by a [credit ledger](lib/credits.ts) |
| [Railway](https://cwa.run/railway) | App hosting, [Postgres with Drizzle](lib/db/schema.ts) and [private media storage](lib/storage.ts) |
| [Sentry](https://cwa.run/sentry) | Error tracking in the web app and generation tasks |
| [Firecrawl](https://cwa.run/firecrawl) and [Greptile](https://cwa.run/greptile) | Research during development and pull request reviews |

## 🚀 Getting started

Use Node.js 22 LTS and npm.

```sh
git clone https://github.com/ThangLuuQuoc/open-higgsfield.git
cd open-higgsfield
npm ci
```

### 1. Set up your services

- **auth-platform** — Run it next to this repo (its README, "Chạy dev"), then create the app there once:

  ```sh
  docker compose exec auth-server bun run seed:open-studio
  ```

  `AUTH_TRUSTED_ORIGINS` in its `.env` has to contain `http://localhost:3000`. To sign up by email it also needs an SMTP server, or the bundled Mailpit in development.
- **Railway** — Create a PostgreSQL database and a private S3-compatible bucket. Use a database URL reachable from your machine and your worker.
- **Trigger.dev** — Create a project and replace the `project` value in [trigger.config.ts](trigger.config.ts) with your project reference.
- **AI Gateway** — Create a Vercel AI Gateway key. Generating media incurs real costs.

### 2. Configure the environment

Create `.env.local` in the project root and fill in your own values.

```dotenv
# auth-platform, and optionally its admin site, where owners manage members
NEXT_PUBLIC_AUTH_URL=http://localhost:3100
NEXT_PUBLIC_AUTH_ADMIN_URL=

# PostgreSQL and bucket storage
DATABASE_URL=
AWS_ENDPOINT_URL=
AWS_DEFAULT_REGION=auto
AWS_S3_BUCKET_NAME=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

# Trigger.dev and AI Gateway
TRIGGER_SECRET_KEY=
AI_GATEWAY_API_KEY=
```

Use the Trigger.dev development key locally. The worker also needs access to `DATABASE_URL`, the `AWS_*` variables and `AI_GATEWAY_API_KEY`. Configure them in Trigger.dev for deployed runs.

### 3. Start the app and worker

Apply the migrations and start Next.js.

```sh
npm run db:migrate
npm run dev
```

In a second terminal, start the Trigger.dev worker from the same directory.

```sh
npx trigger.dev@4.9.3 dev --env-file .env.local
```

Joining the shots of a film and laying sound under a video need [FFmpeg](https://ffmpeg.org/download.html) on the machine the worker runs on, with `ffmpeg` and `ffprobe` on its `PATH`. Deployed tasks bring their own.

Open [localhost:3000](http://localhost:3000), sign up and create an organization. It starts without credits: a super-admin of auth-platform puts it on a plan under **Organization plans** in the account menu ([/admin/plans](http://localhost:3000/admin/plans)). Then generate a clip from the Video tab and follow the run in Trigger.dev.

## 🚢 Deployment

- Deploy the web app and the Trigger.dev tasks separately. Use the production Trigger.dev key on the web server and run the migrations against your production database.
- Serve this app and auth-platform from the same parent domain, for example `studio.example.com` and `auth.example.com`, with `ROOT_DOMAIN=example.com` on auth-platform. The app reads the platform's session cookie, which does not reach another domain. Add the app's address to `AUTH_TRUSTED_ORIGINS` there.
- `NEXT_PUBLIC_AUTH_URL` is fixed when the app is built, and the web server calls that address too.
- For optional Sentry monitoring, set `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN`. Replace the organization and project in [next.config.ts](next.config.ts) before configuring `SENTRY_AUTH_TOKEN` for source maps.

## 📄 License

[MIT](LICENSE) © 2026 Antonio Erdeljac
