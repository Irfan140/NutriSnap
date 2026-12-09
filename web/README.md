# NutriSnap website

This React and TypeScript site introduces the mobile app with a sample meal analysis and links to Google Play. It also hosts the privacy policy and instructions for requesting account deletion.

## Local development

Run these commands from `web/` with Bun installed.

```sh
bun install --frozen-lockfile
bun run dev
```

Use `bun run lint` to check the source. Run `bun run build` to typecheck and produce `dist/`, then `bun run preview` to serve the production build locally.

## Editing and publishing

- Edit the landing page and legal content in [src/pages](./src/pages/). The example meal photograph is served from [public/salmon.jpg](./public/salmon.jpg).
- Update shared contact details and store links in [src/lib/site.ts](./src/lib/site.ts).
- Deploy `dist/` to a static host. The home, privacy, and account deletion pages use the hash routes `#/`, `#/privacy`, and `#/delete-account`.
