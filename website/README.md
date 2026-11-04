# Stimmyz launch website

Standalone Astro static site for the Stimmyz Android app. It builds the launch page, a draft privacy policy, and draft Terms of Service as static HTML, with no runtime server dependency.

## Run locally

Use Node.js 24.22.1 or newer and pnpm 11.25.0. From the repository root, enter the website folder and install dependencies:

```sh
cd website
pnpm install
```

Start the development server with:

```sh
pnpm dev
```

Build the static site and preview the production output with:

```sh
pnpm build
pnpm preview
```

The production output is in `dist/`. Deploy the **contents** of that directory to any static host. Configure Astro's `base` option in `astro.config.mjs` when publishing below a path prefix; navigation links, preview assets, and the theme preview use Astro's base URL.

## Run with Docker

Docker Engine with the Compose plugin is the only host prerequisite. From the
repository root, build and start the standalone static site:

```sh
docker compose -f website/compose.yaml up --build -d
```

Open <http://127.0.0.1:4321/>. Compose binds to loopback by default; choose a
different host port with `WEBSITE_PORT=4322` if needed. To stop and remove the
container, run:

```sh
docker compose -f website/compose.yaml down
```

View its output with:

```sh
docker compose -f website/compose.yaml logs -f website
```

The image builds with the pinned Node 24.22.1 and frozen pnpm lockfile, then
serves only the generated static files through nginx on container port 8080.
The default Docker deployment serves the site at `/`. For a subpath deployment,
set `SITE_BASE` at build time and configure the reverse proxy to strip that
prefix before forwarding requests to the container. `/privacy/` is a static
page; unknown paths return 404 rather than falling back to the home page.

## Pages and assets

- `/` — responsive import-first landing page, a CSS-built soundboard illustration, an editor concept image, and five selectable theme previews.
- `/privacy/` — existing draft policy, intentionally marked `noindex` and carrying its draft notice.
- `/terms/` — proposed Terms of Service, intentionally marked `noindex` and carrying a legal/owner review banner.
- `public/assets/` — supplied logo, launcher icon, neutral board/library UI previews, and a clearly labeled editor concept image.
- `PRIVACY_REVIEW.md` — release checklist for the privacy policy and remaining website launch gates.

The November 4 website handoff refocused the homepage on importing local audio/video files and replaced the board/library screenshots with neutral UI previews. The hero board is a CSS illustration using original placeholder sound names. The editor image is a UI prototype concept, not a verified Android release screenshot; replace it before production marketing. The Terms page is a legal review draft and remains `noindex`. The separate privacy page source was preserved unchanged and remains in draft/noindex pending its own review.

The direct `cookie@2.0.1` dependency ensures Astro's externalized prerender runtime resolves the same ESM cookie package as Astro itself when built inside the Yarn monorepo, whose root `node_modules` contains an older CommonJS cookie package.

Set `SITE_BASE=/soundboard/` when building for a static host subpath (for example, GitHub project pages); omit it for a domain root.
## Before publishing

The privacy page is not release-ready. The October 31 beta policy copy supplies the developer name and privacy and support contacts, but these are not verified facts. Complete `PRIVACY_REVIEW.md`, verify the controller identity and contact paths, inspect the exact active release APK/AABs, providers, network behavior, and backup/deletion behavior, and set the actual publication date. Then remove the draft banner and `noindex` metadata. Do not replace the Google Play “Coming soon” status with a store link until the app is published. Replace the editor concept image with a real, rights-cleared screenshot of the verified release before production marketing. Keep Terms in draft/noindex until owner approval and Lithuanian/EU legal review; keep Privacy in draft/noindex until its separate review gates are complete.

The site includes no analytics, third-party scripts, external fonts, or embedded remote content. A hosting provider may still retain ordinary access logs.
