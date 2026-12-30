# Toybox Bastion

A 3D tower defense game on a tabletop toy diorama, with a hero you steer yourself. Built with Vite, TypeScript, Three.js and Tailwind CSS. All models, textures, effects and sounds are generated in code.

```sh
npm install
npm run dev      # game, API and a local database, with no Cloudflare account needed
npm run build    # type-check and bundle into dist/
npm test         # play the game in a real browser; run `npx playwright install chromium` once first
npm run build:crazygames   # the version for CrazyGames, in dist-crazygames/
```

GitHub runs the build and the tests on every push. A failed run keeps its report and screenshots for a week.

| | Desktop | Touch |
|---|---|---|
| Move hero | WASD or arrow keys | Joystick, bottom left |
| Hero abilities | Q, E | Large round buttons |
| Meteor Strike, Global Freeze | 1, 2 | Small round buttons |
| Build, upgrade, sell | Click a pad or tower | Tap a pad or tower |
| Pause | Esc or P | Pause button |

## Deploy to Cloudflare

One Worker serves both the game and its API, with the `toybox-bastion` D1 database behind it. Cloudflare builds it from GitHub (Workers & Pages, Create, import this repository):

| Setting | Value |
| --- | --- |
| Worker name | `toybox-bastion` (must match `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Migrations `0001` to `0007` are already applied to the live database. After adding a migration, apply it with `npx wrangler d1 migrations apply DB --remote` before the code that needs it goes live. To have every build do that, change the deploy command to `npm run migrate && npx wrangler deploy` and give the build's API token the D1 Edit permission, which the automatic token lacks.

Without a build command, Wrangler builds the game itself, as `wrangler.jsonc` tells it to. Cloudflare has separate build settings for `main` and for other branches, so one of them is easily left empty.

Other branches do not go live. Cloudflare publishes each as a public test copy instead, using the `previews` block in `wrangler.jsonc`. The block is empty, so a test copy has no database: the game plays, but nothing is saved.

To deploy from your own machine instead, run `npx wrangler login` once, then `npm run deploy`.

### Selling boxes

The store has boxes that are paid for with money, through Stripe Checkout with [Managed Payments](https://docs.stripe.com/payments/managed-payments): Stripe is the seller of record, pays the tax of the buyer's country out of the price, sends the receipt, and handles disputes. Without the settings below, the Boxes tab does not show and nothing can be bought. Prices and contents are in `src/services/catalog.ts`.

Try it with test cards first:

1. In Stripe, use an account that has Managed Payments active (Settings, Managed Payments), or activate it. Stripe reviews an account first.
2. Still in Stripe, in test mode, add a webhook endpoint for `https://toyboxbastion.com/api/stripe/webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`.
3. In Cloudflare, under the Worker's Settings, Variables and Secrets, add these as type **Secret**. Never put them in the repository.

| Secret | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | The test key, `sk_test_…`. A restricted key works too, if it may write Checkout Sessions and Refunds. |
| `STRIPE_WEBHOOK_SECRET` | The endpoint's signing secret, `whsec_…` |
| `SHOP_TESTERS` | The email of your account in the game. With a test key, only the accounts listed here see the boxes. Separate several with commas. |

4. Sign in to the game with that account and buy a box with the card `4242 4242 4242 4242`. Fight a battle with one thing from it, then press "Withdraw from contract here" under Account and confirm. The rest of the box should leave the account, its share of the price should show as a refund in Stripe, and an email should arrive.
5. Buy another box, refund all of it in Stripe, and check that it is gone from the game. This is what happens when Stripe's own support refunds someone.

To sell for real, make the webhook endpoint again in live mode and replace the first two secrets with the live ones. Stripe does not allow test purchases with your own card in live mode, so do your testing in the sandbox. Once `SHOP_TESTERS` is deleted, the boxes are on sale to everyone. Deleting `STRIPE_SECRET_KEY` takes them off sale again.

Buyers can withdraw from a purchase for 14 days. If Stripe turns a refund down, the game tries again every hour and writes to the support address about it. To see what is still open: `SELECT * FROM withdrawals WHERE sent IS NULL OR mailed_at IS NULL`.

The terms, privacy and refund pages are `public/terms.html`, `public/privacy.html` and `public/refunds.html`. They name the seller, so change them there if the company or its address changes.

Several games can share the Stripe account. Every payment carries `game: toybox-bastion`, and this game ignores those that do not.

### Email

Both addresses are on `toyboxbastion.com` and go through Cloudflare Email Service, under Compute, Email Service in the dashboard.

- **Password resets** are sent from `noreply@`, which is `MAIL_FROM` in `wrangler.jsonc`. The domain has to stay onboarded under Email Sending. The account also needs the Workers Paid plan (from $5 a month): on the free plan, Cloudflare only delivers to addresses you have verified yourself, and players would wait for a link that never comes.
- **Support** mail goes to `support@`, which the game shows under Account. A rule under Email Routing, Routing Rules forwards it to your own inbox. Without that rule, Cloudflare turns the mail away. To change the address, edit `src/services/contact.ts` and the rule.

To turn password resets off again, remove `MAIL_FROM`.

Locally, emails are not sent. The dev server prints where it saved each one.

## Bulgarian

The game, its rule pages, its emails and Stripe's payment page also exist in Bulgarian, as "Войната на играчките". It is the same game, database and shop, so an account and its purchases work in both. It is at [igrachki.nakilima.com](https://igrachki.nakilima.com), and the game and the pages link to it.

The address is a custom domain of the Worker in Cloudflare, under Settings, Domains & Routes, and stands in `BG_SITE` in `wrangler.jsonc`. `/bg/` on the English address leads there. To move it, add the new address in Cloudflare first and change `BG_SITE` after that. Guests then start afresh, because a browser keeps their progress per address. Whoever has an account signs in and goes on.

On your own computer `/bg/` leads to the live game too. To see your own version there, write `BG_SITE=""` into `.dev.vars`.

After changing a text in the game, add its Bulgarian version to `src/i18n/bg.ts`. `npm test` names every text that has none.

## CrazyGames

`npm run build:crazygames` makes a version of the game that needs no server, in `dist-crazygames/`. Upload everything in that folder, with `index.html` at the top level. In the submission form, choose the option that saves progress with the **Data Module from the CrazyGames SDK**, or players lose their progress.

It is the same game without accounts, the leaderboard, boxes for money, sharing and links, none of which CrazyGames allows or has a use for. Progress is counted in the page, by the same rules as on the server, and kept with the player's CrazyGames account.

`npx vite preview --config vite.crazygames.config.ts` shows it on your own machine. There, CrazyGames' SDK writes to the console what it is told, and shows a text where an advert would be.

Design decisions, and what is left before taking payments, are in [NOTES.md](NOTES.md).
