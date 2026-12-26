# Toybox Bastion

A 3D tower defense game on a tabletop toy diorama, with a hero you steer yourself. Built with Vite, TypeScript, Three.js and Tailwind CSS. All models, textures, effects and sounds are generated in code.

```sh
npm install
npm run dev      # game, API and a local database, with no Cloudflare account needed
npm run build    # type-check and bundle into dist/
npm test         # play the game in a real browser; run `npx playwright install chromium` once first
```

GitHub runs the build and the tests on every push. A failed run keeps its report and screenshots for a week.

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

Migrations `0001` to `0005` are already applied to the live database. After adding a migration, apply it with `npx wrangler d1 migrations apply DB --remote` before the code that needs it goes live. To have every build do that, change the deploy command to `npm run migrate && npx wrangler deploy` and give the build's API token the D1 Edit permission, which the automatic token lacks.

Without a build command, Wrangler builds the game itself, as `wrangler.jsonc` tells it to. Cloudflare has separate build settings for `main` and for other branches, so one of them is easily left empty.

Other branches do not go live. Cloudflare publishes each as a public test copy instead, using the `previews` block in `wrangler.jsonc`. The block is empty, so a test copy has no database: the game plays, but nothing is saved.

To deploy from your own machine instead, run `npx wrangler login` once, then `npm run deploy`.

Diamond packs are hidden until real payments exist. To see them on your own machine, with a test checkout that gives them away, put `TEST_CHECKOUT=true` in a file named `.dev.vars`.

### Email

Both addresses are on `toyboxbastion.com` and go through Cloudflare Email Service, under Compute, Email Service in the dashboard.

- **Password resets** are sent from `noreply@`, which is `MAIL_FROM` in `wrangler.jsonc`. The domain has to stay onboarded under Email Sending. The account also needs the Workers Paid plan (from $5 a month): on the free plan, Cloudflare only delivers to addresses you have verified yourself, and players would wait for a link that never comes.
- **Support** mail goes to `support@`, which the game shows under Account. A rule under Email Routing, Routing Rules forwards it to your own inbox. Without that rule, Cloudflare turns the mail away. To change the address, edit `src/services/contact.ts` and the rule.

To turn password resets off again, remove `MAIL_FROM`.

Locally, emails are not sent. The dev server prints where it saved each one.

Design decisions, and what is left before taking payments, are in [NOTES.md](NOTES.md).
