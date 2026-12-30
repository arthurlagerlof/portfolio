# Portfolio

The site is built with Astro and published as static files.

## Development

Use Node.js 24 and run:

```sh
npm ci
npm run dev
```

Run `npm run build` to generate the site in `dist/`, or `npm run preview` to serve an existing build locally.
Run `npm run check` for TypeScript checks and `npm test` for the engine tests.

## Project cards backend

`backend/` is a FastAPI service that writes project cards from the READMEs of your public GitHub repositories, stored in PostgreSQL. Copy `backend/.env.example` to `backend/.env`, fill it in, then run:

```sh
cd backend
python -m venv .venv
.venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app
```

It syncs on startup and every `SYNC_INTERVAL_MINUTES`; `python -m app.sync` syncs once, and `python -m app.sync --regenerate` also rewrites every AI-written card. Cards list at most three technologies per category. OpenAI is only called when a repository is new or its README differs from the last one processed. The model keeps the existing card if it is still sufficient; only cards it writes are tagged as summarized automatically. Cards of removed repositories are hidden without any LLM call. Forks and repositories without a README are ignored. A failed API call is retried at the next sync.

To keep a repository away from the LLM, add its name to the comma-separated `EXCLUDED_REPOS` and restart. Hand-written cards of excluded repositories stay as they are; AI-written ones are hidden.

The hand-written cards are seeded into the database from `backend/app/seed_cards.json` (images remain in `public/images`), where `repo_name` links a card to its repository. Existing rows are never overwritten by the seed. Cards without a repository (ZoneTask, Funding Advisor) are never changed.

The site renders the cards from `GET /api/projects` and falls back to the cards in the HTML if that fails. `npm run dev` uses `http://localhost:8000`.

To deploy, create a Render Blueprint from `render.yaml` and fill in the secrets and `ALLOWED_ORIGINS` (the site's origin). Then set `PUBLIC_PROJECTS_API_URL` to the Render URL in the Netlify build environment. A free Render service only syncs while awake.

## Watercolor experiment

The portfolio hero uses the same watercolor renderer and scroll-responsive drying as the experiment. Its image carousel keeps the original photographs as a fallback if WebGL is unavailable; reduced-motion preferences pause the carousel and pigment movement.

Run the development server and open `/experiments`. The image starts wet and gradually dries; faster scrolling re-wets it and increases diffusion and movement. The sliders set the maximum effect, and pausing freezes the drying and scroll response. Select either local image, or use **Show original** and the original-image link to compare. The image and controls remain HTML; the decorative canvas does not receive pointer events. If WebGL or image processing is unavailable, the original image remains visible. Reduced-motion preferences start with a dry, paused image; the pause button can explicitly resume motion.

The generic `StyleEngine` interface and typed registry live in `src/visual-engine/StyleEngine.ts`. A `WatercolorConfig` combines a loaded `HTMLImageElement` with settings from `src/experiments/config.ts`; settings can later come from an API. The source must be same-origin or loaded with suitable CORS permission. `WatercolorStyle.ts` manages animation, resizing, and cleanup, while `WatercolorSurface.ts` owns the PixiJS texture, two reusable render buffers, and shader resources.

`source.frag.glsl` prepares edge-preserving color washes from the image. `diffusion.frag.glsl` displaces and bleeds that pigment along a slowly evolving flow field with a shared clock, preventing the field from stretching into increasingly fine ripples; `watercolor.frag.glsl` adds edge deposits, palette tint, granulation, and paper texture. Each frame is computed directly from the prepared image, so as the paint dries the displacement and bleed shrink continuously and pigment slides into place instead of crossfading to the photograph. The photograph underneath stays hidden until the renderer covers it (or is revealed if rendering fails). A config may add `transition: { source, amount }`; the second image's colors then bloom into the wet paint as `amount` goes from 0 to 1. The hero uses this to wet the current image, change its colors and dry into the next one, every 10 seconds. Its About panel is a small separate WebGL lens (`src/portfolio/glass.ts`) that shows the unfiltered photographs and refracts them at the panel edges. The diffusion is an artistic approximation, not a physical fluid simulation. Buffer resolution is capped to limit GPU load, and the image is prepared again when the image, seed, or buffer dimensions change.

To add another style, implement `StyleEngine` with its own configuration type, register a factory in the experiment's registry, and select it independently of the page's content.