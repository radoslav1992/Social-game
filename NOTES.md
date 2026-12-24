# Notes

## Assumptions

- **Name.** The brief did not give one, so the game is called "Toybox Bastion".
- **Font.** Grandstander (SIL Open Font License) is installed from npm and bundled. It is the only asset not generated in code; models, textures, icons, effects and audio all are.
- **Hero.** The hero has no health bar. Boss slams knock the hero back and disable nearby towers for 2 seconds. Hero damage grows 12% per wave.
- **Waves.** The next wave can be called once the current one has finished spawning. The bonus is 1.5 gold per second skipped. Waves start by themselves when the timer ends.
- **Endless Mode** unlocks by clearing wave 10. It can continue from that win or start fresh from the menu, with a boss every 5 waves.
- **Global Freeze** holds bosses for the full 5 seconds. Hero freezes and stuns last 35% as long on bosses.
- **Diamonds.** 2 per cleared wave, 20 per boss, 100 for the first win. New players start with 60, plus one of each powerup.
- **Powerups** are not spent if there are no enemies on the board. Using one you have run out of pauses the battle and opens the Store.
- **Music** plays only while a boss is alive. Its tempo and layers build as the boss nears the core or loses health.
- **Portrait screens** view the board from its short end, and movement stays relative to the screen.

## Structure

- `src/game/config.ts` holds all balance numbers.
- `src/game/Engine.ts` owns the loop and match state. It knows nothing about accounts or diamonds; it emits events, and `src/main.ts` turns those into rewards and screens.
- `src/assets/Toy.ts` merges primitives into one mesh per model, with colour and finish stored per vertex so nearly every toy shares one material. Enemies and projectiles are instanced. Particles, digits, health bars and lightning share two sprite batches.
- If a device cannot hold about 50 FPS for two seconds, render resolution drops a step (never below 1x).

## Connecting real services

`src/main.ts` constructs the three implementations to replace:

| Interface | Now | Replace with |
|---|---|---|
| `AuthService` | `LocalAuthService` | Supabase Auth |
| `SaveService` | `LocalSaveService` | A `profiles` row per user with row-level security |
| `PaymentProvider` | `SimulatedPayments` | Stripe Checkout or Lemon Squeezy |

Before taking real money:

- Grant diamonds on a server, from the payment provider's webhook. At present the browser owns the balance, so a player can edit it.
- Do the same for spending, or a tampered client can unlock everything.
- A hosted checkout redirects away and back, so `confirm` needs to run on return.

Local accounts exist only on the device. Passwords are stored as salted PBKDF2 hashes, which requires https or localhost; on a plain http address (such as a phone on your network) registration is refused and guest play still works.
