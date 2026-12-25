# Notes

## Assumptions

- **Name.** The brief did not give one, so the game is called "Toybox Bastion".
- **Font.** Grandstander (SIL Open Font License) is installed from npm and bundled. It is the only asset not generated in code; models, textures, icons, effects and audio all are.
- **Hero.** The hero has no health bar. Boss slams knock the hero back and disable nearby towers for 2 seconds. Hero damage grows 12% per wave.
- **Waves.** The next wave can be called once the current one has finished spawning. The bonus is 1.5 gold per second skipped. Waves start by themselves when the timer ends.
- **Endless Mode** unlocks by clearing wave 10. It can continue from that win or start fresh from the menu, with a boss every 5 waves.
- **Global Freeze** holds bosses for the full 5 seconds. Hero freezes and stuns last 35% as long on bosses.
- **Diamonds.** 2 per cleared wave and 20 per boss in the Garden, 3 and 35 in the Sandpit, 100 for the first win on either. New players start with 60, plus one of each powerup.
- **Powerups** are not spent if there are no enemies on the board. Using one you have run out of pauses the battle and opens the Store.
- **Music** plays only while a boss is alive. Its tempo and layers build as the boss nears the core or loses health.
- **Portrait screens** view the board from its short end, and movement stays relative to the screen.
- **"Improve even further and grow"** was read two ways: more game (a second board) and more players (sharing, link previews, home-screen install). Public leaderboards were left out, because they would show player names to strangers and need a decision first.
- **Sandpit.** The second board opens at a best run of wave 5, so that most players meet it before they win the first. Its route is about a quarter longer, so enemies there have 1.45x health. Scripted players who win the Garden with 20 lives win the Sandpit with 10 to 20.
- **Sandpit boss.** The crab dives under the boards for about three seconds at a time. Towers cannot aim at it or hurt it there, but the hero and Meteor Strike can, and either brings it up. Global Freeze brings it up too.
- **Best wave** is shared between boards. The chosen board is remembered on the device only.
- **Guide.** New players get it in their first battle, once per device, and the first wave waits for them. Anyone can replay it from the pause menu. Leaving the battle early does not count as having seen it.
- **Continuing a battle.** One battle is kept per device. It is saved every three seconds, when the page is hidden or closed, and with "Save and leave". Starting a new battle replaces it, and winning or losing clears it. Shots in the air are not saved. It continues with whichever hero and skin are equipped at the time.
- **Diamond packs** are hidden while `TEST_CHECKOUT` is `"false"`, and the Diamonds tab lists how to earn them instead. Diamonds already given away were left alone.

## Structure

- `src/game/config.ts` holds all balance numbers.
  The Worker imports it too, so nothing in it may touch the browser. Device checks go in `src/game/device.ts`.
- `src/game/boards.ts` holds each board's route, pads, toughness, unlock, waves, boss and rewards. The Worker imports it as well. `Map.ts` builds one at a time, so phones never hold two.
- `src/services/SavedBattle.ts` keeps the battle in progress in local storage. Raise its `VERSION` when a change to boards, waves or towers would make older saves wrong.
- `src/game/Engine.ts` owns the loop and match state. It knows nothing about accounts or diamonds; it emits events, and `src/main.ts` turns those into rewards and screens.
- `src/assets/Toy.ts` merges primitives into one mesh per model, with colour and finish stored per vertex so nearly every toy shares one material. Enemies and projectiles are instanced. Particles, digits, health bars and lightning share two sprite batches.
- If a device cannot hold about 50 FPS for two seconds, quality drops a step: resolution to 1.5x, then the camera effects go, then resolution to 1x.

## Look

The board is meant to look like a real toy set on a walnut table by a window.

- **Surfaces.** `Toy.ts` stores a finish per vertex: roughness, metalness, glow, and one of six grains (plastic, wood, metal, cloth, stone, paint). All six read one generated texture, so the whole set still draws with one material.
- **Light** is one warm window with shadows, a faint cool fill, and reflections from a small generated room. `Contacts.ts` adds the soft dark patch under anything that stands on the board.
- **Camera effects** (`Lens.ts`) are corner shading, a slight glow, and background blur on the title screen only. Damage numbers and markers are drawn afterwards, so they stay sharp.
- **Phones** skip the camera effects, the surface relief and enemy shadows, and get fewer leaves.
- **Interface.** Anything you press is moulded plastic, anything you read is card, and title bars are stained wood. A button's shine and edge are worked out from its one `--c` colour.

## Backend

`worker/` holds the API, `migrations/` the database schema. The Worker imports prices, waves and rewards from `src/services/catalog.ts`, `src/game/boards.ts` and `src/game/config.ts`, so the two sides cannot disagree.

- **Guests** get a database row the first time they do something worth saving. Registering turns that row into the account, which carries progress over. Signing in to a different account leaves the guest's progress on the device for later.
- **Sessions** are random tokens in HttpOnly cookies, valid for 30 days (a year for guests). The database keeps only their hashes.
- **Passwords** never leave the browser. It runs 600,000 rounds of PBKDF2 and sends the result, which the Worker salts and hashes again. The slow part runs in the browser because the Workers free plan allows 10 ms of CPU per request. The cost is that the server cannot check password length itself. Sign-in attempts are limited per IP address, not per email, so nobody can lock a player out by failing on purpose.
- **Purchases** are single conditional updates, so simultaneous requests cannot overspend or buy twice. Pressing Buy again after a lost reply does not charge twice either.
- **Battle rewards** are calculated by the server. The battle itself runs in the browser, so the server checks reported waves against the shortest time they could take. A script can still claim waves at that pace; stopping that would mean simulating battles on the server.
- **One battle at a time** earns diamonds per player. Starting another, in a second tab or on another device, ends rewards for the first, even if it is continued later.
- **Password resets.** The reply is the same whether or not an email has an account. A link works once, for an hour, and another cannot be sent for two minutes. The token sits after the `#` in the link, which browsers do not send to servers, and the database keeps only its hash. The player types their email again because it is part of how the browser stretches the password. Setting a new password signs out every other device.
- **Offline**, the game is playable but nothing is saved.
- **Wrangler** and version 1 of Cloudflare's Vite plugin are used. Version 2 needs the newer `cf` tool, and `cf migrate` converts the config if you want to switch.

## Sharing and install

- **Shared links** go to `/share?wave=8`, which the Worker answers with a title and picture for the preview and then sends people to the game. The home page is still served without running the Worker.
- **Images.** `public/share.jpg` and the icons are renders of the game. Redo them if the look changes.
- **Home screen.** The manifest makes the game installable. There is no service worker, so it still needs a connection to start.

## Before launch

- **Payments.** Create a Stripe Checkout or Lemon Squeezy session in `createOrder` (`worker/player.ts`), add a webhook route that verifies the provider's signature and marks the order paid, and replace `SimulatedPayments` in the client.
- **Password reset emails** need a sending domain. The steps are in the README. Until then, a player who forgets their password cannot get back in.
- **Email verification** does not exist. Someone who registers with a mistyped email cannot reset their password.
- **Account deletion** has no button yet. Deleting a `users` row removes everything linked to it.
