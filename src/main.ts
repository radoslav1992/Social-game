import './ui/style.css';
import { AudioEngine } from './audio/AudioEngine';
import { heroModel } from './assets/heroes';
import { enemyModel } from './assets/enemies';
import { towerModel } from './assets/towers';
import { BOARDS, BOARD_ORDER, type BoardId } from './game/boards';
import { HERO_ORDER, STAR_LIVES, TOWER_ORDER, starsFor, type EnemyKind, type HeroId, type PowerupId, type SkinId, type TowerKind } from './game/config';
import type { Insets } from './game/CameraRig';
import { daily, dayEnds } from './game/daily';
import { Engine } from './game/Engine';
import { MISSIONS, MISSION_PRIZE, STICKERS, STICKER_ORDER, STICKER_PRIZES, FOILS, type StickerId } from './game/goals';
import { LEVELS, isLevel, isOpen, payAt, type Level } from './game/levels';
import { FACE, home, t, tn } from './i18n';
import { AuthService } from './services/AuthService';
import { SaveService } from './services/SaveService';
import { PORTAL, portal } from './services/portal';
import { savedBattle } from './services/SavedBattle';
import { Session } from './services/Session';
import { POWERUPS, SKIN_ORDER } from './services/catalog';
import { storage } from './services/storage';
import { StoreService } from './services/StoreService';
import { Account } from './ui/Account';
import { dailyResult, streakLine } from './ui/daily';
import { $, clickSounds, html, Modal } from './ui/dom';
import { Goals, sticker, toSpend, type GoalArt } from './ui/Goals';
import { Guide } from './ui/Guide';
import { HUD } from './ui/HUD';
import { icon } from './ui/icons';
import { Loader } from './ui/Loader';
import { MainMenu } from './ui/MainMenu';
import { Ranking } from './ui/Ranking';
import { Shop } from './ui/Shop';
import { Withdrawal } from './ui/Withdrawal';
import { stars } from './ui/stars';
import { TouchControls } from './ui/TouchControls';
import { TowerMenu } from './ui/TowerMenu';

const MUTE_KEY = 'toybox.muted';
const BOARD_KEY = 'toybox.board';
const LEVEL_KEY = 'toybox.level';

async function boot(): Promise<void> {
  // The font, the engine, then a portrait for every hero, skin and tower.
  const loader = new Loader(2 + HERO_ORDER.length + SKIN_ORDER.length + TOWER_ORDER.length);

  const session = new Session(new AuthService(), new SaveService());
  const store = new StoreService(session);
  // Loads alongside everything else. A slow server must not hold up the menu; its reply is shown when it comes.
  const embedded = portal.start(); // progress may be kept there, so it goes first
  const started = embedded.then(() => session.start());
  const waited = Promise.race([started, new Promise((done) => setTimeout(done, 1500))]);

  // The digit sprites are drawn with the display face, so it has to be ready first.
  await document.fonts.load(`900 40px '${FACE}'`, '0123456789').catch(() => []);
  await embedded;
  await loader.step();

  const root = document.documentElement;
  let touch = matchMedia('(pointer: coarse)').matches;
  root.classList.toggle('touch', touch);

  const audio = new AudioEngine();
  /** Their own choice. The site around the game can ask for silence as well. */
  let muted = storage.get(MUTE_KEY) === '1';
  audio.setMuted(muted || portal.quiet);
  clickSounds(audio);

  const insets = (): Insets => {
    const [w, h] = [innerWidth, innerHeight];
    if (h > w) return { top: 118, bottom: touch ? 186 : 96, left: 6, right: 6 };
    if (touch) return { top: h < 480 ? 54 : 66, bottom: 10, left: 132, right: h < 480 ? 92 : 176 };
    return { top: 70, bottom: 74, left: 16, right: 16 };
  };
  const canvas = $<HTMLCanvasElement>(document, '#game');
  let pick = BOARD_ORDER.find((id) => id === storage.get(BOARD_KEY)) ?? 'garden';
  /** The pick, or the first board if this player has yet to open it. */
  const board = (): BoardId => (session.profile.highestWave >= BOARDS[pick].unlock ? pick : 'garden');
  let harder: Level = ((n) => (isLevel(n) ? n : 1))(Number(storage.get(LEVEL_KEY)));
  /** The level they picked, or the highest open on that board. */
  const level = (id: BoardId): Level => ([3, 2, 1] as const).find((l) => l <= harder && isOpen(session.profile.stars, id, l)) ?? 1;
  const engine = new Engine(canvas, audio, insets, pick);
  await loader.step();

  // Portraits for menus, rendered once from the real models.
  const heroArt = {} as Record<HeroId, string>;
  const skinArt = {} as Record<SkinId, string>;
  const towerArt = {} as Record<SkinId, Record<TowerKind, string>>;
  const bgs: Record<HeroId, string> = { captain: '#EFC3AE', snowbot: '#BBD2E6', sparky: '#F1DCA0', rex: '#CFE0B0', pip: '#E8C9A0', cosmo: '#CFC3EA', presto: '#E9C1D3' };
  const towerShots = (skin: SkinId): Generator<string> => engine.portraits(TOWER_ORDER.map((k) => ({ group: towerModel(k, 0, skin).group, bg: '#CFDDB4' })));
  const byTower = (urls: string[]): Record<TowerKind, string> => Object.fromEntries(urls.map((u, i) => [TOWER_ORDER[i], u])) as Record<TowerKind, string>;
  const towerThumbs = (skin: SkinId): Record<TowerKind, string> => (towerArt[skin] ??= byTower([...towerShots(skin)]));
  const drawAll = async (shots: Generator<string>): Promise<string[]> => {
    const urls: string[] = [];
    for (const url of shots) { urls.push(url); await loader.step(); }
    return urls;
  };
  (await drawAll(engine.portraits(HERO_ORDER.map((id) => ({ group: heroModel(id).group, bg: bgs[id], yaw: 0.35 }))))).forEach((u, i) => { heroArt[HERO_ORDER[i]] = u; });
  (await drawAll(engine.portraits(SKIN_ORDER.map((s) => ({ group: towerModel('cannon', 2, s).group, bg: '#CFDDB4' }))))).forEach((u, i) => { skinArt[SKIN_ORDER[i]] = u; });
  await waited;
  let skin = session.profile.skin;
  towerArt[skin] = byTower(await drawAll(towerShots(skin)));

  // ---- UI ----
  const ui = $(document, '#ui');
  ui.before(html('<div class="vignette"></div>'));
  const notes = html('<div class="absolute inset-x-0 top-[24%] grid justify-items-center gap-2 px-4" aria-live="polite"></div>');
  const toast = (text: string): void => {
    const t = html(`<div class="toast card px-4 pt-2 pb-1.5 text-center font-extrabold">${text}</div>`);
    notes.replaceChildren(t);
    setTimeout(() => t.remove(), 2400);
  };
  const banner = (text: string, color: string): void => {
    const t = html(`<div class="banner rounded-2xl px-6 pt-3 pb-2 text-3xl font-black sm:text-5xl" style="--c:${color}">${text}</div>`);
    notes.replaceChildren(t);
    setTimeout(() => t.remove(), 2100);
  };

  // These need the server.
  const withdrawal = PORTAL ? null : new Withdrawal(session, store, (why) => account?.openSignIn(why));
  const account = PORTAL ? null : new Account(session, () => withdrawal?.open());
  const ranking = PORTAL ? null : new Ranking(session);
  const shop = new Shop(session, store, audio, { heroes: heroArt, skins: skinArt, towers: () => towerThumbs(skin) }, (why) => account?.open(why), () => withdrawal?.open());
  /** Portraits of the bosses for the album, drawn when it is first opened. */
  let bossArt: Partial<Record<EnemyKind, string>> | null = null;
  const goalArt: GoalArt = {
    heroes: heroArt,
    towers: () => towerThumbs(skin),
    bosses: () => {
      if (bossArt) return bossArt;
      const kinds = BOARD_ORDER.map((id) => BOARDS[id].boss);
      const urls = [...engine.portraits(kinds.map((k) => ({ group: enemyModel(k), bg: '#BFD9C0' })))];
      engine.resize();
      return (bossArt = Object.fromEntries(kinds.map((k, i) => [k, urls[i]])));
    },
  };
  const goals = new Goals(session, goalArt);
  const towerMenu = new TowerMenu(engine, towerThumbs(skin), () => session.profile.towers);
  const joystick = new TouchControls(engine);

  const usePower = (id: PowerupId): void => {
    if (engine.mode !== 'battle' || engine.paused) return;
    if (engine.challenge !== null) { toast(t('Everyone plays the daily challenge without powerups.')); return; }
    if (session.profile.powerups[id] < 1) {
      openShop('powerups', t('You are out of {0}. The battle is paused while you shop.', t(POWERUPS[id].name)));
      return;
    }
    if (id === 'meteor' ? engine.powerups.meteor() : engine.powerups.freeze()) session.usePowerup(id);
    else { audio.play('deny'); toast(engine.enemies.list.length ? t('{0} is still working.', t(POWERUPS[id].name)) : t('No enemies on the board yet.')); }
  };
  const setSound = (): void => {
    audio.setMuted(muted || portal.quiet);
    hud.setMuted(audio.muted);
  };
  portal.onQuiet = setSound;
  const toggleMute = (): void => {
    muted = !muted;
    storage.set(MUTE_KEY, muted ? '1' : '0');
    setSound();
  };

  const pauseModal = new Modal(t('Paused'));
  pauseModal.el.style.width = 'min(92vw, 380px)';
  pauseModal.body.append(html(`<div class="grid gap-3"><p class="card px-3 pt-2.5 pb-2 leading-snug" data-rules hidden></p><button class="btn c-mint" data-a="resume">${t('Resume')}</button>
    <button class="btn" data-a="shop">${t('Store')}</button><button class="btn" data-a="guide">${t('Show me how to play')}</button><button class="btn" data-a="quit">${t('Save and leave')}</button></div>`));
  const pause = (): void => {
    if (engine.mode !== 'battle' || engine.paused) return;
    engine.paused = true;
    const { name, line } = engine.challenge === null ? LEVELS[engine.level] : engine.twist;
    const rules = $(pauseModal.body, '[data-rules]');
    rules.hidden = engine.challenge === null && engine.level === 1;
    rules.innerHTML = `<b class="block">${t(name)}</b>${t(line)}`;
    pauseModal.open();
  };
  const resumeIfClear = (): void => {
    if (!document.querySelector('dialog[open]')) { engine.paused = false; canvas.focus(); }
  };
  pauseModal.onClose = resumeIfClear;
  shop.modal.onClose = resumeIfClear;
  if (withdrawal) withdrawal.modal.onClose = resumeIfClear;

  const hud = new HUD(engine, session, { power: usePower, pause, mute: toggleMute });
  const openShop = (tab?: Parameters<Shop['open']>[0], note?: string): void => {
    if (engine.mode === 'battle') engine.paused = true;
    shop.open(tab, note);
  };
  pauseModal.body.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).dataset.a;
    if (a === 'shop') openShop();
    else if (a) {
      pauseModal.close();
      if (a === 'quit') { keepBattle(); goMenu(); }
      else if (a === 'guide') guide.start();
    }
  });

  const pickBoard = (id: BoardId): void => {
    pick = id;
    storage.set(BOARD_KEY, id);
    engine.setBoard(board());
  };
  const menu = new MainMenu(session, heroArt, {
    play: (endless, challenge) => startBattle(endless, challenge),
    today: () => ({ ...daily(session.today), ends: dayEnds(session.today) }),
    saved: () => {
      const saved = savedBattle.for(session.user.id);
      return saved && { board: saved.game.board, level: saved.game.level ?? 1, wave: Math.max(1, saved.game.waves.wave), endless: saved.game.waves.endless, challenge: (saved.game.challenge ?? null) !== null };
    },
    resume: () => resumeBattle(),
    preview: (id) => { if (engine.mode === 'menu' && engine.hero.id !== id) engine.hero.setModel(id); },
    board,
    pickBoard,
    level,
    pickLevel: (l) => { harder = l; storage.set(LEVEL_KEY, String(l)); },
    showBoard: (id) => engine.setBoard(id),
    hole: (top, bottom) => { engine.rig.hole = { top, bottom }; },
    unlock: (id) => {
      store.buyHero(id).then((ok) => {
        audio.play(ok ? 'buy' : 'deny');
        if (!ok) shop.short(true);
      }, (e: Error) => { audio.play('deny'); toast(e.message); });
    },
    shop: () => shop.open(),
    diamonds: () => shop.open('diamonds'),
    account: () => account?.open(),
    ranking: () => ranking?.open(menu.list),
    goals: () => goals.open(toSpend(session.profile) ? 'workshop' : undefined),
  });
  const guide = new Guide(engine, towerMenu, () => touch, () => toast(t('That is all you need. Protect the crystal.')));
  ui.append(joystick.el, hud.el, towerMenu.el, guide.el, menu.el, notes);

  // ---- what they have earned ----
  interface News { text: string; diamonds: number; sticker?: StickerId; foil?: number }
  /** Missions and stickers that have come in and not been shown yet. In battle they wait for its end, so nothing covers the board. */
  let news: News[] = [];
  let known = { user: '', week: 0, paid: 0, stickers: {} as Partial<Record<StickerId, number>> };
  const noteNews = (): void => {
    const { user, profile: p } = session;
    if (known.user === user.id) {
      for (const id of p.week.paid.slice(known.week === p.week.n ? known.paid : 0)) news.push({ text: t('Mission done: {0}', t(MISSIONS[id].text)), diamonds: MISSION_PRIZE });
      for (const id of STICKER_ORDER) {
        const [had, has] = [known.stickers[id] ?? 0, p.stickers[id] ?? 0];
        if (has > had) news.push({ text: `${t(`${FOILS[has - 1]} sticker`)}: ${t(STICKERS[id].name)}`, diamonds: STICKER_PRIZES.slice(had, has).reduce((n, d) => n + d, 0), sticker: id, foil: has });
      }
    } else news = [];
    known = { user: user.id, week: p.week.n, paid: p.week.paid.length, stickers: { ...p.stickers } };
  };
  const newsList = (list = news): string => list.map((n) => `<li class="flex items-center gap-2.5 text-left font-extrabold leading-tight">${n.sticker ? sticker(n.sticker, n.foil!, goalArt, 'sticker-small') : `<i class="block size-11 p-1.5">${icon.check}</i>`}
    <span class="flex-1 pt-0.5">${n.text}</span><span class="flex items-center gap-1 pt-0.5">+${n.diamonds}<i class="size-5">${icon.diamond}</i></span></li>`).join('');
  /** Shows what came in while there was no better moment. */
  const tellNews = (): void => {
    if (!news.length || engine.mode !== 'menu') return;
    const some = news.slice(0, innerHeight < 480 ? 2 : 3);
    const more = news.length - some.length;
    const note = html(`<ul class="toast card grid gap-2 px-4 py-2.5">${newsList(some)}${more ? `<li class="text-center text-sm">${t('and {0} more in Goals', more)}</li>` : ''}</ul>`);
    news = [];
    notes.replaceChildren(note);
    setTimeout(() => note.remove(), 4200);
  };

  // ---- flow ----
  let bestBefore = 0;
  let starsBefore = session.profile.stars;
  /** Whoever withdraws from a purchase gets their money back for what they have never fought with. */
  const noteUse = (): void => {
    if (engine.mode === 'battle') session.playedWith({ heroes: [session.profile.hero], skins: [session.profile.skin], towers: engine.towers.list.map((t) => t.kind) });
  };
  /** Boss tricks that only a hero can spoil. Each is explained once a visit. */
  const tips: Partial<Record<EnemyKind, string>> = {
    crab: t('The crab dived under the boards. Towers cannot reach it, but your hero can dig it out.'),
    saucer: t('The saucer is about to jump ahead. Hit it with your hero to stop it.'),
    duck: t('The duck blew a bubble around itself. Your hero can burst it with one hit.'),
  };
  const enterBattle = (): void => {
    noteUse();
    bestBefore = session.profile.highestWave;
    starsBefore = session.profile.stars;
    menu.show(false);
    hud.show(true);
    joystick.show(touch);
    if (guide.fresh && bestBefore === 0) guide.start();
  };
  /** `again` names the level for another go right after a battle. */
  const startBattle = (endless: boolean, challenge = false, again?: Level): void => {
    savedBattle.clear();
    const day = challenge ? session.today : null;
    if (day !== null && daily(day).board !== engine.map.id) { // midnight has passed since the board was put out
      engine.toMenu();
      engine.setBoard(daily(day).board);
    }
    const at = challenge ? 1 : again ?? level(engine.map.id);
    session.startBattle(engine.map.id, day ?? undefined, at);
    engine.startBattle(session.profile.hero, session.profile.skin, endless || challenge, day, at, session.profile.workshop);
    enterBattle();
    if (guide.active) return;
    if (challenge) toast(`${t(engine.twist.name)}. ${t(engine.twist.line)}`);
    else if (engine.level > 1) toast(`${t(LEVELS[engine.level].name)}. ${t(LEVELS[engine.level].line)}`);
    else toast(t(touch ? 'Tap a glowing pad to build. Drag on the left to move.' : 'Click a glowing pad to build. Move with WASD or the arrow keys.'));
  };
  const resumeBattle = (): void => {
    const saved = savedBattle.for(session.user.id);
    if (!saved) return;
    if (typeof saved.game.challenge !== 'number') pickBoard(saved.game.board);
    engine.resumeBattle(saved.game, session.profile.hero, session.profile.skin, session.profile.workshop);
    session.resumeBattle(saved.run);
    enterBattle();
    toast(t('Here is where you left off. Get ready.'));
  };
  /** Phones close pages without warning, so this also runs every few seconds. */
  const keepBattle = (): void => {
    if (engine.mode === 'battle' && (engine.waves.wave > 0 || engine.towers.list.length)) savedBattle.keep(session.user.id, session.battle, engine.save());
  };
  setInterval(() => { if (!engine.paused) keepBattle(); }, 3000);
  addEventListener('pagehide', keepBattle);
  const goMenu = (): void => {
    guide.stop();
    towerMenu.close();
    engine.toMenu();
    engine.setBoard(board());
    hud.show(false);
    joystick.show(false);
    menu.show(true);
    tellNews();
  };

  const result = new Modal(t('Result'), '', false);
  result.el.style.width = 'min(92vw, 420px)';
  /** The server decides both of these, and its answer can come after the screen is built. */
  const syncResult = (): void => {
    const paid = result.body.querySelector('[data-earned]');
    if (paid) paid.textContent = String(session.earned);
    const unlocked = result.body.querySelector('[data-unlocked]');
    if (unlocked) unlocked.textContent = session.profile.endlessUnlocked ? ` ${t('Endless Mode is unlocked.')}` : '';
    const streak = result.body.querySelector('[data-streak]');
    if (streak) streak.textContent = streakLine(session.profile.streak, engine.challenge);
    const list = result.body.querySelector<HTMLElement>('[data-news]');
    if (list && news.length) { list.insertAdjacentHTML('beforeend', newsList()); list.hidden = false; news = []; }
    const shopAt = result.body.querySelector<HTMLElement>('[data-a=workshop]');
    const spare = toSpend(session.profile);
    if (shopAt) {
      shopAt.hidden = !spare;
      shopAt.innerHTML = `${icon.star}<span class="pt-0.5">${tn(spare, 'Use your star in the workshop', 'Use your {0} stars in the workshop')}</span>`;
    }
  };
  /** Opens the phone's own share sheet, or copies the link where there is none. */
  const share = async (): Promise<void> => {
    const wave = engine.waves.cleared;
    const day = engine.challenge;
    const text = day !== null ? `${dailyResult(day, wave, session.profile.streak)}\n`
      : engine.mode === 'won' ? t('I saved the crystal in Toybox Bastion. Can you?') : tn(wave, 'I cleared {0} wave in Toybox Bastion. Can you beat that?', 'I cleared {0} waves in Toybox Bastion. Can you beat that?');
    const query = [...(day === null ? [] : ['daily']), ...(wave ? [`wave=${wave}`] : [])].join('&');
    const url = `${location.origin}${home}share${query && `?${query}`}`;
    if (navigator.share) { await navigator.share({ text, url }).catch(() => {}); return; } // closing the sheet counts as an error
    const label = $(result.body, '[data-share]');
    label.textContent = await navigator.clipboard.writeText(`${text}${day === null ? ' ' : ''}${url}`).then(() => t('Link copied'), () => t('Could not copy'));
  };
  const showResult = (won: boolean): void => {
    savedBattle.clear();
    guide.stop();
    towerMenu.close();
    $(result.el, '[data-title]').textContent = t(won ? 'The crystal is safe' : 'The crystal broke');
    const opened = BOARD_ORDER.map((id) => BOARDS[id]).filter((b) => b.unlock > bestBefore && b.unlock <= engine.waves.cleared).map((b) => t(b.name));
    const { lives } = engine;
    const next = STAR_LIVES[starsFor(lives)];
    const { map, level: at } = engine;
    const above = won && at < 3 ? ((at + 1) as Level) : null;
    const fresh = above && !isOpen(starsBefore, map.id, above);
    result.body.innerHTML = `
      ${won ? `<div class="mb-2 text-center">${stars(starsFor(lives), 'size-14', at)}</div>` : ''}
      <p class="mb-3 leading-snug">${won ? `${at > 1 ? tn(lives, 'You cleared all ten waves on {1} with {0} life left.', 'You cleared all ten waves on {1} with {0} lives left.', t(LEVELS[at].name)) : tn(lives, 'You cleared all ten waves with {0} life left.', 'You cleared all ten waves with {0} lives left.')}${next ? ` ${t(next === STAR_LIVES[2] ? 'Keep {0} for all three stars.' : 'Keep {0} for a second star.', next)}` : ''}${fresh ? ` ${t('{0} is now open on this board.', t(LEVELS[above].name))}` : ''}<span data-unlocked></span>` : engine.challenge === null ? t('You held out until wave {0}. Try more slowing towers near the bends.', engine.waves.wave) : `${t('You held out until wave {0} of today’s challenge. Try again as often as you like: your best one counts.', engine.waves.wave)}<span data-streak></span>`}${opened.length ? ` ${t(opened.length > 1 ? 'You opened new boards: {0}.' : 'You opened a new board: {0}.', opened.join(t(' and ')))}` : ''}</p>
      <dl class="mb-4 grid grid-cols-[1fr_auto] items-center gap-y-1 card p-3">
        <dt>${t('Waves cleared')}</dt><dd class="text-right font-extrabold">${engine.waves.cleared}</dd>
        <dt>${t('Diamonds earned')}</dt><dd class="flex items-center justify-end gap-1 font-extrabold"><i class="size-5">${icon.diamond}</i><span data-earned>${session.earned}</span></dd></dl>
      <ul class="mb-4 grid gap-2 card p-3" data-news hidden></ul>
      <div class="grid gap-3"><button class="btn c-sun" data-a="workshop" hidden></button>${won ? `${above ? `<button class="btn c-coral" data-a="harder">${t('Play it on {0}', t(LEVELS[above].name))}</button>` : ''}<button class="btn c-mint" data-a="endless">${t('Keep going in Endless')}</button>` : `<button class="btn c-coral" data-a="retry">${t('Try again')}</button>`}
        <div class="flex gap-3">${PORTAL ? '' : `<button class="btn c-sun flex-1" data-a="share">${icon.share}<span class="pt-0.5" data-share>${t('Share')}</span></button>
        <button class="btn !px-3" data-a="ranking" aria-label="${t('This week’s leaderboard')}">${icon.trophy}</button>`}<button class="btn flex-1 !px-2" data-a="menu">${t('Main menu')}</button></div></div>`;
    bestBefore = Math.max(bestBefore, engine.waves.cleared);
    noteNews();
    syncResult();
    setTimeout(() => result.open(), won ? 1500 : 900);
  };
  result.body.addEventListener('click', async (e) => {
    const a = (e.target as Element).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'share') { void share(); return; }
    if (a === 'ranking') { ranking?.open(engine.challenge === null ? engine.map.id : 'daily'); return; }
    if (a === 'workshop') { goals.open('workshop'); return; }
    if (a === 'harder' || a === 'retry') {
      const buttons = result.body.querySelectorAll('button');
      buttons.forEach((b) => { b.disabled = true; }); // one press is enough
      await portal.pause();
    }
    result.close();
    if (a === 'endless') engine.continueEndless();
    else if (a === 'harder') {
      harder = (engine.level + 1) as Level;
      storage.set(LEVEL_KEY, String(harder));
      startBattle(false, false, harder);
    } else if (a === 'retry') startBattle(engine.waves.endless, engine.challenge !== null, engine.level);
    else goMenu();
  });

  engine.events.on('waveStart', (wave, boss) => {
    audio.play('wave');
    if (engine.towers.music) audio.play('tune');
    banner(boss ? t('Boss wave') : t('Wave {0}', wave), boss ? 'var(--color-coral)' : 'var(--color-sun)');
  });
  engine.events.on('built', noteUse);
  engine.events.on('waveCleared', (wave) => session.waveCleared(wave));
  engine.events.on('bossDown', () => { session.bossDown(); toast(t('Boss down. +{0} diamonds', payAt(BOARDS[engine.map.id].pay, engine.level).boss)); });
  engine.events.on('trick', (kind) => {
    if (tips[kind]) toast(tips[kind]);
    delete tips[kind];
  });
  engine.events.on('won', () => { session.won(engine.lives); portal.happy(); showResult(true); });
  engine.events.on('lost', () => showResult(false));
  engine.events.on('frame', () => { hud.update(); towerMenu.update(); guide.update(); portal.play(engine.mode === 'battle' && !engine.paused); });
  engine.events.on('resize', () => menu.measure());

  session.onProblem = toast;
  const showProfile = (): void => {
    engine.setBoard(menu.board); // signing in or out can lock or unlock the saved pick
    hud.syncPowerups();
    noteNews();
    if (result.el.open || engine.mode === 'won' || engine.mode === 'lost') syncResult();
    else tellNews();
    if (session.profile.skin !== skin) {
      skin = session.profile.skin;
      engine.towers.setSkin(skin);
      towerMenu.close();
      towerMenu.setThumbs(towerThumbs(skin));
      engine.resize();
    }
    if (engine.mode === 'battle' && engine.hero.id !== session.profile.hero) {
      engine.hero.setModel(session.profile.hero);
      hud.show(true);
    }
    noteUse();
  };
  session.onChange(showProfile);
  showProfile(); // catches a reply that arrived while the last portraits were being drawn

  // ---- input ----
  const held = new Set<string>();
  const readKeys = (): void => {
    if (joystick.active) return;
    const on = (...codes: string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0);
    engine.input.x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    engine.input.y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
  };
  addEventListener('keydown', (e) => {
    audio.unlock();
    if (engine.mode !== 'battle' || engine.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    held.add(e.code);
    readKeys();
    if (e.repeat) return;
    if (e.code === 'KeyQ') engine.abilityQ() || audio.play('deny');
    else if (e.code === 'KeyE') engine.abilityE() || audio.play('deny');
    else if (e.code === 'Digit1' || e.code === 'Numpad1') usePower('meteor');
    else if (e.code === 'Digit2' || e.code === 'Numpad2') usePower('freeze');
    else if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (towerMenu.isOpen && e.code === 'Escape') towerMenu.close();
      else pause();
    }
  });
  addEventListener('keyup', (e) => { held.delete(e.code); readKeys(); });
  addEventListener('blur', () => { held.clear(); readKeys(); });

  canvas.tabIndex = -1;
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.focus(); engine.tap(e.clientX, e.clientY); });
  addEventListener('pointerdown', (e) => {
    audio.unlock();
    if (e.pointerType !== 'touch' || touch) return;
    touch = true;
    root.classList.add('touch');
    if (engine.mode === 'battle') joystick.show(true);
    engine.resize();
  }, true);
  for (const type of ['gesturestart', 'gesturechange', 'contextmenu']) document.addEventListener(type, (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!(e.target as Element).closest('dialog')) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keepBattle(); pause(); } });

  /** Links from emails, from Stripe and from other pages lead to a part of the game. */
  const openLink = (): void => {
    const reset = /^#reset=([0-9a-f]{64})$/.exec(location.hash);
    if (reset) {
      history.replaceState(null, '', home);
      account?.openReset(reset[1]);
    }
    const paid = new URLSearchParams(location.search).get('box');
    if (paid || location.hash === '#boxes') { // back from Stripe, with or without having paid
      history.replaceState(null, '', home);
      void started.then(() => { if (paid) void shop.opened(paid); else shop.open('boxes'); });
    }
    addEventListener('pageshow', () => shop.back());
    if (location.hash === '#withdraw') { // from the page about refunds
      history.replaceState(null, '', home);
      void started.then(() => withdrawal?.open());
    }
    if (location.hash === '#daily') { // from a shared result
      history.replaceState(null, '', home);
      menu.showDaily();
    }
  };

  menu.show(true);
  engine.start();
  await loader.finish();
  portal.loaded();
  if (!PORTAL) openLink();
  void started.then((online) => { if (!online) toast(t('The server could not be reached. You can play, but progress will not be saved.')); });
  if (import.meta.env.DEV) Object.assign(window, { game: engine, session });
}

boot().catch((err: unknown) => {
  console.error(err);
  document.querySelector('#loader')?.remove();
  $(document, '#ui').append(html(`<p class="panel absolute inset-x-4 top-1/3 mx-auto max-w-md p-5 text-center text-lg font-extrabold">${t('Toybox Bastion needs WebGL 2. Turn on hardware acceleration or try another browser.')}</p>`));
});
