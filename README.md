# NutriSnap

<p align="center">
  <img src="./.github/assets/banner.png" alt="NutriSnap mobile app"/>
</p>

NutriSnap estimates nutrition from a meal photo. Sign in with Google, take a picture or choose one from your gallery, and review estimated calories, macros, fiber, vitamins, and minerals. Each report includes a health score from 0 to 100, meal advice, and suggested alternatives.

[Get NutriSnap on Google Play](https://play.google.com/store/apps/details?id=com.irfan140.NutriSnap)

## Using the app

- **Home** lets you submit a meal and read its nutrition report.
- **History** lets you reopen past analyses or delete a meal.
- **Profile** shows meal totals, average health score, and daily streaks.
- **Account deletion** can be requested by email through the website’s account deletion page.

## Repository

| Directory | Purpose |
| --- | --- |
| [mobile](./mobile/) | Expo and React Native app with Expo Router, native Google sign-in, Better Auth, and TanStack Query |
| [server](./server/) | Bun and Express API, Better Auth sessions in PostgreSQL, Prisma data access, and a BullMQ worker backed by Redis |
| [web](./web/README.md) | React and Vite marketing site, privacy policy, and account deletion instructions |

## How analysis works

1. The mobile app exchanges a native Google ID token for a Better Auth session. It uses the session cookie from SecureStore to authenticate API calls with a bearer token.
2. The app prepares a JPEG, requests a short-lived upload URL from `POST /api/uploads/presign`, and uploads the photo directly to private Cloudflare R2 storage.
3. The app submits the image key to `POST /api/aifood`. The API checks ownership and upload size, creates an analysis, and returns its ID when queued. Each user can submit up to 20 analyses per hour.
4. A BullMQ worker reads the image, requests a nutrition estimate through LangChain and OpenAI, validates the response with Zod, and saves the outcome in PostgreSQL.
5. The app polls `GET /api/aifood/:id` for up to four minutes. If polling times out, the user can check History later.

For local setup, environment configuration, verification commands, and deployment details, see the [repository guide](./AGENTS.md). Native Google sign-in requires a development or preview build.
