# Toybox Bastion

A 3D tower defense game on a tabletop toy diorama, with a hero you steer yourself. Built with Vite, TypeScript, Three.js and Tailwind CSS. All models, textures, effects and sounds are generated in code.

```sh
npm install
npm run dev      # game, API and a local database, with no Cloudflare account needed
npm run build    # type-check and bundle into dist/
```

| | Desktop | Touch |
|---|---|---|
| Move hero | WASD or arrow keys | Joystick, bottom left |
| Hero abilities | Q, E | Large round buttons |
| Meteor Strike, Global Freeze | 1, 2 | Small round buttons |
| Build, upgrade, sell | Click a pad or tower | Tap a pad or tower |
| Pause | Esc | Pause button |

## Deploy to Cloudflare

One Worker serves both the game and its API, with the `toybox-bastion` D1 database behind it. Cloudflare builds it from GitHub (Workers & Pages, Create, import this repository):

| Setting | Value |
| --- | --- |
| Worker name | `toybox-bastion` (must match `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Migrations `0001` and `0002` are already applied to the live database. After adding a migration, apply it with `npx wrangler d1 migrations apply DB --remote` before the code that needs it goes live. To have every build do that, change the deploy command to `npm run migrate && npx wrangler deploy` and give the build's API token the D1 Edit permission, which the automatic token lacks.

To deploy from your own machine instead, run `npx wrangler login` once, then `npm run deploy`.

Diamond packs are hidden until real payments exist. To see them on your own machine, with a test checkout that gives them away, put `TEST_CHECKOUT=true` in a file named `.dev.vars`.

Design decisions, and what is left before taking payments, are in [NOTES.md](NOTES.md).
