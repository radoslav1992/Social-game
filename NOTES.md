# Notes

## Assumptions

- **Name.** The brief did not give one, so the game is called "Toybox Bastion".
- **Font.** Grandstander (SIL Open Font License) is installed from npm and bundled. It is the only asset in the game not generated in code; models, textures, icons, effects and audio all are. The pages around the game also have pictures and a film of it, and a copy of the font.
- **Hero.** The hero has no health bar. Boss slams knock the hero back and disable nearby towers for 2 seconds. Hero damage grows 12% per wave.
- **Waves.** The next wave can be called once the current one has finished spawning. The bonus is 1.5 gold per second skipped. Waves start by themselves when the timer ends.
- **Endless Mode** unlocks by clearing wave 10. It can continue from that win or start fresh from the menu, with a boss every 5 waves.
- **Global Freeze** holds bosses for the full 5 seconds. Hero freezes and stuns last 35% as long on bosses.
- **Diamonds.** Each board pays more than the last, per cleared wave and per boss: Garden 2 and 20, Sandpit 3 and 35, Snow Day 4 and 50, Moon Base 5 and 70. The first win on any board pays 100. New players start with 60, plus one of each powerup.
- **Powerups** are not spent if there are no enemies on the board. Using one you have run out of pauses the battle and opens the Store.
- **Music** plays only while a boss is alive. Its tempo and layers build as the boss nears the core or loses health.
- **Portrait screens** view the board from its short end, and movement stays relative to the screen.
- **"Improve even further and grow"** was read two ways: more game (a second board) and more players (sharing, link previews, home-screen install). Public leaderboards were left out at first, because they would have shown player names to strangers.
- **Sandpit.** The second board opens at a best run of wave 5, so that most players meet it before they win the first. Its route is about a quarter longer, so enemies there have 1.55x health. Ignoring the crab while it is dug in costs 10 lives.
- **Sandpit boss.** The crab dives under the boards for about three seconds at a time. Towers cannot aim at it or hurt it there, but the hero and Meteor Strike can, and either brings it up. Global Freeze brings it up too.
- **Snow Day** opens at wave 10, so winning any board opens it. Its route crosses itself, and the pads inside the loop see everyone twice. The boss is a snowman that loses a snowball at two thirds and at one third of its health. Each one breaks into six snowlings, and what is left of it is smaller and faster.
- **Moon Base** opens at wave 15, which means going on into Endless Mode. Scripted players with the starter towers and heroes clear 17 or 18 waves on the first two boards. The boss is a saucer that stands still for 1.7 seconds and then jumps 5.5 units ahead. Any hit from the hero or Meteor Strike in that time stops the jump and stuns it. Towers do not stop it.
- **Paddling Pool** opens at wave 12, between Snow Day and Moon Base. Frogs sit still and then leap, so slow shots often land behind them. The boss is a duck that blows a bubble around itself every nine seconds. The bubble takes 16% of the duck's health in damage from towers before it bursts, and stops slowing, stunning and pushing. One hit from the hero or Meteor Strike bursts it and stuns the duck.
- **Difficulty.** Enemies have 1.55, 1.65, 2.2 and 1.9 times the Garden's health on the other four boards. With only the starter towers, a scripted Tin Captain who fights wins all five, and towers alone lose all five. In the Paddling Pool the captain, Pip and Cosmo still won at 2.4 times, and Snowbot lost there near the end. Moon Base is hard on some heroes: in two battles each, Tin Captain, Rex and Cosmo won both and Sparky won one. Snowbot used to lose there every time, so his snowballs now burst: they do a little more damage, reach 0.9 around whoever they hit, and slow by 35% instead of 30%.
- **Locked boards** can be looked at from the title screen, so players see what they are playing for.
- **Bought towers** cost 180 to 300 diamonds, and are for variety more than power. A board is as winnable without them.
  - *Top Spinner* throws a top onto the route ahead of its target. It rolls back toward the gate and hits everyone it meets once. It is about as strong as the Brass Cannon, but better against long lines than against clumps.
  - *Water Pump* does little damage. Its jet carries enemies back along the route and leaves them wet for three seconds. Tesla Bobble hurts wet enemies 1.4 times as much. A second jet carries a wet enemy less far, so a few pumps cannot hold a wave in place forever. Bosses barely move.
  - *Music Box* never fires. It speeds up every tower in range by 20, 30 or 40%. Only the strongest box in range counts, and it multiplies with Sparky's Overclock. Its range is wide (6 to 8) because pads stand about 4 apart. It holds a player back early and pays off on a full board, by about one wave of Endless.
  - *Firework Rack* fires seldom and far, up to 9.2, and ignores armor. It is the only tower that goes for the strongest enemy unless told otherwise. Its burst is small, so it is a poor answer to crowds.
- **Fire rate.** Towers and heroes used to throw away the time left over between two shots, so they fired more slowly on slower screens: a Tesla Bobble did a quarter more damage at 144 frames a second than at 30. They now carry it over. Tesla Bobble's damage was lowered to match what it did at 60.
- **Daily challenge.** Every day has one battle that is the same for everyone: a board and a twist, on Endless rules. Both follow from the date in UTC, and a pair comes back after 35 days. It can be played even if its board is still locked, as often as you like.
  - It pays what the board pays, plus 10 diamonds for each of the first ten waves, once a day. The server works out what is left of that from the player's best battle of the day.
  - It has its own leaderboard, which starts over at midnight UTC. A battle counts for the day it began on.
  - It gives no stars, but its waves count toward the best wave and so toward opening boards.
  - Powerups are off, free ones included, so that nobody can buy a place on its leaderboard. Bought heroes and towers are allowed: they do about as well as the free ones.
  - Days in a row count once a wave has been cleared that day, and a streak ends when a whole day goes by without one. Every seventh day pays 100 diamonds. The server works the streak out from the player's saved results, so deleting old daily results would shorten it.
  - A shared result has a blue brick for each wave and a red one for each boss wave. Its link opens the daily challenge.
  - Scripted players with the starter towers and Tin Captain get to between wave 12 and 21 on all 35.
- **Aiming.** Each tower goes for the first in line unless the player picks last, strongest or nearest on its card. The choice is saved with the battle. Strongest means most full health, so towers do not swing between two of a kind.
- **Bought heroes** cost 250 to 700 diamonds. In scripted battles they do about as well as Tin Captain, who is free.
- **Presto** throws cards that hop to two more enemies, or come round once more for the same one if nobody else is near. Abracadabra turns enemies into rabbits for 3.6 seconds: they walk at a third of their speed and have no armor. Bosses stay themselves, with ears, lose their armor and slow down by about 40%. Scripted battles with the starter towers: ten wins out of ten on Moon Base, against four out of four for Rex and Pip and one out of four for Sparky.
  - *Clockwork Rex* bites, charges, and roars, which sends enemies running back the way they came for two seconds. Bosses run for a third of that.
  - *Pirate Pip*'s blunderbuss hits everyone in front. Enemies Pip knocks out pay half as much gold again, the dash picks 2 gold each from up to five pockets, and Broadside drops seven cannonballs along the line.
  - *Cosmo*'s ray hits everyone in a line. Lift-off scorches whatever is close and carries Cosmo over towers. Gravity Well drags enemies on that stretch of the route together. Bosses in it are only slowed.
- **Clearing a wave.** A wave counts, and pays its gold, once all its enemies and those of every wave before it are gone. It used to wait until the board was empty, so players who called waves early or got far in Endless were credited with fewer waves than they had beaten. The Sandpit's enemies went from 1.45x to 1.55x health to make up for the gold arriving sooner.
- **Stars.** A win gives one star, two with at least 10 of the 20 lives left, and three with at least 18. The best result per board is kept. Stars pay no diamonds, because only the browser knows how many lives were left. Wins from before stars existed have none, because their lives were never recorded.
- **"A reason to return for a long time"** was answered with things to work toward rather than timers or things to buy: two harder levels per board, stars that can be put to use, three missions a week and a sticker album. Nothing in them is sold for money, and nobody who stays away loses anything they have.
- **Levels.** A win opens the next level on that board. Hard and Expert multiply enemy health by numbers that belong to the board (`harder` in `boards.ts`), because boards differ a lot in how much more they can take. One in six enemies is golden (2.4 times the health, 2.5 times the gold), and on Expert one in six comes in a bubble that takes half its health from towers but bursts at one blow from a hero. They pay 1.5 and 2 times the diamonds, plus 50 and 100 for the first win on each board.
  - Scripted players with the starter towers win Hard on every board, with few lives left on some. On Expert they lost all 98 battles without the workshop. With 30 stars in it, which can be won on the first two levels, they win about four in five. With 42 they win nearly always.
- **Workshop.** Stars are kept, not spent, and can be moved for free, so nobody can choose wrongly. The three steps of a track cost one, two and three stars. Everything together would take 72 and there are 45 to win, so there is always something to choose. It is left out of the daily challenge, which stays the one list where everyone plays the same battle. The leaderboards of the boards allow it, and Hard and Expert battles count there too.
- **Missions** are the same three for everyone and change on Monday at 00:00 UTC. One of them is always about the daily challenge. The first progress of a week starts it for a player, from their totals at that moment.
- **Stickers.** The last ones take months: 3,000 waves, or 120 daily challenges. The waves of earlier leaderboard results count, as far as those were still saved when stickers came. The rest starts from zero, because bosses and wins had not been counted.
- **Rewards arrive by themselves** with the next wave a player clears. There is nothing to collect, and nothing lapses when a week ends.
- **Leaderboard.** Each board ranks the most waves cleared in one battle, and any battle counts. On a tie, whoever got there first is ahead. Weeks start on Monday at 00:00 UTC, and a battle counts for the week it began in.
- **Leaderboard names** are drawn from two word lists plus a number, such as "Brave Otter 42", and nobody is listed before picking one. Players cannot type a name, which keeps real names, insults and links off a public page without anyone having to moderate it.
- **Best wave** is shared between boards. The chosen board is remembered on the device only.
- **Guide.** New players get it in their first battle, once per device, and the first wave waits for them. Anyone can replay it from the pause menu. Leaving the battle early does not count as having seen it.
- **Continuing a battle.** One battle is kept per device. It is saved every three seconds, when the page is hidden or closed, and with "Save and leave". Starting a new battle replaces it, and winning or losing clears it. Shots in the air are not saved. It continues with whichever hero and skin are equipped at the time.
- **Boxes** are what can be bought with money. Four are themed (a hero, a tower and a tower skin each) and four are packs of everything of one kind, or of everything. Rules they follow, and should keep:
  - The store shows everything in a box before it is paid for. Paid random contents count as gambling in some countries, and the EU's proposed Digital Fairness Act would ban them for minors.
  - Diamonds cannot be bought. Packs of them existed only as a test, and no money was ever taken for them. The same proposal would switch off bought game currency for minors by default.
  - Everything in a box can also be earned with diamonds, and powerups are not sold for money.
  - Only accounts can buy, because a guest who clears their cookies would lose what they paid for.
  - A full refund takes back what the box added, unless another paid box also holds it. Partial refunds made in Stripe and disputes change nothing in the game.
  - Someone who already owns part of a box is told so, and pays the full price. A box with nothing new in it cannot be bought.
- **Changing one's mind.** EU law gives buyers 14 days to withdraw, and online shops have to offer it as a function: a button named "Withdraw from contract here", then "Confirm withdrawal", then an email with the content, date and time. Everyone gets it, under Account, under the boxes and from the page about refunds (`worker/withdraw.ts`, `src/ui/Withdrawal.ts`, `src/services/withdrawal.ts`).
  - Whatever they have fought a battle with stays theirs, and the rest is refunded. A hero or skin counts from the start of a battle, a tower once it is built. Each thing's share of the price follows its price in diamonds, and cents are rounded up for the player. Changing a price in diamonds therefore changes what is owed for boxes already sold.
  - The game reports what is on the board along with the battle's progress. Someone who tampers with their own game could hide that they used something, and get money back for a toy they then lose.
  - What counts as used is noted on one paid box at most, and never for something they had earned before buying the box.
  - The statement and the change to the account are written together. The refund and the email follow, and the Worker repeats whichever failed every hour. A refund made by hand in Stripe after the withdrawal counts as the refund, so nothing is paid twice.
  - The button works for six more days than it says, because the law moves a last day that falls on a weekend or holiday.
  - Nothing is on sale without email, because a withdrawal could not be confirmed.
- **Four tower skins** came with the themed boxes: Big Top, Space Station, Treasure Ship and Jungle. They cost 180 to 250 diamonds.

- **Pages for search engines.** `public/` has four pages written by hand, each about something a player might look for: how to play, 3D tower defense in a browser, games like Thronefall, and playing on a phone. They hold their text themselves, because a search engine cannot read much from a 3D game. The page about Thronefall says that we make this game, says when Thronefall is the better choice, and names other games. Prices on the how to play page are checked against the game by a test.
- **Addresses that do not exist** used to open the game and claim to be fine. They now show `public/404.html` with a real "not found" answer.

## Structure

- `src/game/config.ts` holds all balance numbers.
  The Worker imports it too, so nothing in it may touch the browser. Device checks go in `src/game/device.ts`.
- `src/game/boards.ts` holds each board's route, pads, toughness, unlock, waves, boss and rewards. The Worker imports it as well. `src/assets/themes.ts` holds how each one looks. `Map.ts` builds one at a time, so phones never hold two.
- `src/game/daily.ts` holds the twists and picks the day's challenge. The Worker imports it too. Changing the order or number of twists or boards changes what is on today.
- `src/game/levels.ts`, `workshop.ts` and `goals.ts` hold the harder levels, what stars can do, and the missions and stickers. The Worker counts and pays with the same files. Changing the order or number of missions changes which ones are on this week.
- `src/game/Daylight.ts` moves the light through the day and holds the string lights. Its table of hours is the place to change how a wave looks.
- To add a tower, hero or board, add its id to the type in `config.ts` or `boards.ts`. The type checker then lists every table that needs an entry: numbers, price, model, icon and theme.
- `src/assets/water.ts` draws the pool's water: moving ripples, light on the floor, foam where it meets the path, and up to 14 rings from splashes (6 on phones).
- `src/game/Debris.ts` throws the bricks, cogs and springs an enemy comes apart into. At most 60 at once, 24 on phones.
- `src/game/Tops.ts` runs the spinning tops. Everything else a tower fires is in `Projectiles.ts`.
- `src/services/nicknames.ts` holds the words for leaderboard names. The Worker checks names against the same lists, so removing a word does not rename players who already have it.
- `src/services/SavedBattle.ts` keeps the battle in progress in local storage. Raise its `VERSION` when a change to boards, waves or towers would make older saves wrong.
- `src/game/Engine.ts` owns the loop and match state. It knows nothing about accounts or diamonds; it emits events, and `src/main.ts` turns those into rewards and screens.
- `src/assets/Toy.ts` merges primitives into one mesh per model, with colour and finish stored per vertex so nearly every toy shares one material. Enemies and projectiles are instanced. Particles, digits, health bars and lightning share two sprite batches.
- If a device cannot hold about 50 FPS for two seconds, quality drops a step: resolution to 1.5x, then the camera effects go, then resolution to 1x.

## Look

The board is meant to look like a real toy set on a walnut table by a window.

- **Surfaces.** `Toy.ts` stores a finish per vertex: roughness, metalness, glow, and one of six grains (plastic, wood, metal, cloth, stone, paint). All six read one generated texture, so the whole set still draws with one material.
- **Light** is one warm window with shadows, a faint cool fill, and reflections from a small generated room. `Contacts.ts` adds the soft dark patch under anything that stands on the board.
- **Time of day.** A battle starts in the morning. The sun goes round and warms, wave 10 is fought at dusk, and Endless goes on through the night and back to morning by wave 20. The string lights come on as it gets dark. The board itself is never darker than you can comfortably read.
- **Camera effects** (`Lens.ts`) are corner shading, a slight glow, and background blur on the title screen only. Damage numbers and markers are drawn afterwards, so they stay sharp.
- **Bangs** light up what is around them for a moment, using two lamps that are always there.
- **Phones** skip the camera effects, the surface relief, enemy shadows and the lamps for bangs, and get fewer leaves.
- **Interface.** Anything you press is moulded plastic, anything you read is card, and title bars are stained wood. A button's shine and edge are worked out from its one `--c` colour.

## Pages around the game

- `public/*.html` and `public/pages/pages.css` are served as they are, without a build step. A new page also needs a line in `public/sitemap.xml` and links in the other pages' footers.
- `scripts/video` films the game for videos, and `scripts/pages` takes the pictures for the pages. Both are explained in `scripts/video/README.md`.
- **Visitor counter:** Cloudflare Web Analytics. Cloudflare adds it to every page of the domain by itself, so there is no code for it here, only a paragraph on the privacy page. By default Cloudflare leaves out visitors from the EU, the UK and Switzerland; in the dashboard this is under Web Analytics, Manage site.

## Bulgarian

- **The English text is the key.** `t('Sell {0}', gold)` shows it as it is, or its translation from `src/i18n/bg.ts`, which only Bulgarian visitors download. The tables in `src/game` and `src/services` stay English and are translated where they are shown. A text without a translation shows in English.
- **`<html lang>` decides** the language in the browser. `worker/site.ts` makes the Bulgarian title page out of `index.html`, so there is no second one to keep up to date, and it swaps the addresses once `BG_SITE` is set. The rule pages in `public/bg/` are written by hand: change them together with the English ones.
- **The server speaks English** with the game, which translates its errors. The game says in `x-lang` which language it runs in, and the server uses that for emails and for Stripe.
- **Emails sent later** by the hourly job do not know the language, since it is not stored. A name written in Cyrillic gets Bulgarian.
- **Fonts.** Grandstander has no Cyrillic, so Bulgarian uses Shantell Sans, which has the letter shapes used in Bulgaria.
- **Names on the leaderboard** are given in English and translated on screen, with the right gender: `nickname` in `src/i18n/index.ts`.
- **On its own address,** a page that does not exist is answered in English, because Cloudflare serves it without asking the Worker.
- **Not translated:** the three search pages (`free-tower-defense-game` and so on), the film, and the CrazyGames version, which leaves the Bulgarian texts out.

## Tests

`npm test` starts the game with its real Worker and an empty local database, then plays it in Chromium. Results go to `.wrangler/`.

- `server.spec.js` covers money, rewards, accounts and the leaderboard without a browser. `menu`, `battle` and `store` click through the game. `balance` has scripted players fight whole campaigns.
- Any error thrown by the game fails the test it happens in.
- `tests/worker.js` is the real server plus one address that lets a test change the database. Only the tests use it. They used to change the file from a second program, which now and then locked it just as the game was buying something.
- `tests/vite.config.js` switches on the test checkout and simulated email, and leaves out reflections and most shadow detail, which are very slow without a graphics card. The tests therefore say nothing about how the game looks.
- `crazygames.spec.js` plays the version for CrazyGames, with a stand-in for their SDK, on a second address.
- `bulgarian.spec.js` finds texts without a translation, looks for English left on the screen, and checks the emails, the payment page and the move to an address of its own. `tests/words.js` collects the texts from the code: a new table of texts has to be added there.
- They do not cover sound, real phones or real email.

## Backend

`worker/` holds the API, `migrations/` the database schema. The Worker imports prices, waves and rewards from `src/services/catalog.ts`, `src/game/boards.ts` and `src/game/config.ts`, so the two sides cannot disagree.

- **Guests** get a database row the first time they do something worth saving. Registering turns that row into the account, which carries progress over. Signing in to a different account leaves the guest's progress on the device for later.
- **Sessions** are random tokens in HttpOnly cookies, valid for 30 days (a year for guests). The database keeps only their hashes.
- **Passwords** never leave the browser. It runs 600,000 rounds of PBKDF2 and sends the result, which the Worker salts and hashes again. The slow part runs in the browser because the Workers free plan allows 10 ms of CPU per request. The cost is that the server cannot check password length itself. Sign-in attempts are limited per IP address, not per email, so nobody can lock a player out by failing on purpose.
- **Purchases** are single conditional updates, so simultaneous requests cannot overspend or buy twice. Pressing Buy again after a lost reply does not charge twice either.
- **Towers a player owns** are checked when buying, not when building, because battles run in the browser. Someone who tampers with their own game can build one they have not bought.
- **Battle rewards** are calculated by the server. The battle itself runs in the browser, so the server checks reported waves against the shortest time they could take. A script can still claim waves at that pace, for diamonds or for a place on the leaderboard; stopping that would mean simulating battles on the server. No battle counts past wave 45. Scripted players clear about 18 with every tower fully upgraded, and only got past 45 by using hundreds of free powerups.
- **Removing someone from the leaderboard** means deleting their row: `DELETE FROM scores WHERE user_id = (SELECT user_id FROM profiles WHERE nickname = '…')`.
- **Totals** for missions and stickers (`profiles.tally`) only grow from progress the server has checked against the clock. A win gives at least one star on its own evidence. Two or three depend on the lives the browser reports, so stars can be cheated for but pay nothing by themselves.
- **One battle at a time** earns diamonds per player. Starting another, in a second tab or on another device, ends rewards for the first, even if it is continued later.
- **Password resets.** The reply is the same whether or not an email has an account. A link works once, for an hour, and another cannot be sent for two minutes. The token sits after the `#` in the link, which browsers do not send to servers, and the database keeps only its hash. The player types their email again because it is part of how the browser stretches the password. Setting a new password signs out every other device.
- **Offline**, the game is playable but nothing is saved.
- **Wrangler** and version 1 of Cloudflare's Vite plugin are used. Version 2 needs the newer `cf` tool, and `cf migrate` converts the config if you want to switch.

## CrazyGames

- **One flag** decides: `PORTAL` in `src/services/portal.ts`. It is a constant in each build, so the website carries none of this, and CrazyGames gets no code for accounts or payments worth speaking of.
- **`src/services/offline.ts`** answers the requests the server would get. It repeats the rules in `worker/player.ts` and `worker/goals.ts` without their guards against cheating, because there is nothing to win from others. `tests/offline.spec.js` sends the same battles and purchases to both and compares every reply, so a change to one without the other fails.
- **Adverts** can only come between two battles, after "Try again" or "Play it on Hard", never on the way to a menu. CrazyGames itself allows one every three minutes and none during the trial period. The game goes on if no advert answers within ten seconds.
- **What the site hears:** when loading is done, when a battle runs or stops, and when one is won.
- **Without the SDK**, blocked or on another address, the game plays and keeps progress on the device.
- Adverts a player chooses to watch for a reward are not built. They only make sense once the game is out of its trial.

## Sharing and install

- **Shared links** go to `/share?wave=8`, which the Worker answers with a title and picture for the preview and then sends people to the game. The home page is still served without running the Worker.
- **Images.** `public/share.jpg` and the icons are renders of the game. Redo them if the look changes.
- **Home screen.** The manifest makes the game installable. There is no service worker, so it still needs a connection to start.

## Before launch

- **Payments** are built and wait for Stripe's keys. See "Selling boxes" in the README. `TAX_CODE` in `worker/checkout.ts` is Stripe's general one for digital services. A lawyer should read the terms, privacy and refund pages once.
- **Email verification** does not exist. Someone who registers with a mistyped email cannot reset their password.
- **Account deletion** has no button yet. Deleting a `users` row removes everything linked to it, except the record of payments, which loses its link to the player.
