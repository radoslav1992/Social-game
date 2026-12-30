/**
 * True in the build for CrazyGames (`npm run build:crazygames`), which has no server, accounts, leaderboard,
 * boxes or links. In the normal build this is a plain `false`, so everything behind it is left out.
 */
export const PORTAL = import.meta.env.MODE === 'crazygames';

/** The parts of CrazyGames' SDK the game uses. https://docs.crazygames.com/sdk/intro/ */
interface Sdk {
  init(): Promise<void>;
  readonly environment: 'crazygames' | 'local' | 'disabled' | 'uninitialized';
  readonly ad: { requestAd(type: 'midgame', callbacks: { adStarted(): void; adError(error: unknown): void; adFinished(): void }): void };
  readonly game: {
    readonly settings: { muteAudio: boolean };
    addSettingsChangeListener(fn: (settings: { muteAudio: boolean }) => void): void;
    happytime(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    loadingStart(): void;
    loadingStop(): void;
  };
  readonly data: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
}
declare global { interface Window { CrazyGames?: { SDK: Sdk } } }

/** Longest wait for the SDK. Away from CrazyGames it takes 7 seconds to say that it is off. */
const PATIENCE = 9000;
/** Longest wait for an advert to begin, in case the SDK never answers. */
const AD_PATIENCE = 10_000;

/** The site the game is embedded on. Every part of it can be missing, and the game then plays without. */
class Portal {
  private sdk: Sdk | null = null;
  private playing = false;
  /** The site's own sound setting, which goes over the game's. */
  private hushed = false;
  private showing = false;
  /** Called whenever `quiet` may have changed. */
  onQuiet: () => void = () => {};

  /** The game must make no sound: the site says so, or an advert is on. */
  get quiet(): boolean { return this.hushed || this.showing; }

  async start(): Promise<void> {
    const sdk = window.CrazyGames?.SDK;
    if (!PORTAL || !sdk) return;
    try {
      await Promise.race([sdk.init(), new Promise((_, late) => setTimeout(late, PATIENCE))]);
      if (sdk.environment !== 'crazygames' && sdk.environment !== 'local') return;
      this.sdk = sdk;
      sdk.game.loadingStart();
      this.hushed = sdk.game.settings.muteAudio;
      sdk.game.addSettingsChangeListener((s) => { this.hushed = s.muteAudio; this.onQuiet(); });
    } catch { /* the SDK is missing something, so play without it */ }
  }
  /** Tells the site something, if it is there to hear it. */
  private tell(what: 'loadingStop' | 'happytime' | 'gameplayStart' | 'gameplayStop'): void {
    try { this.sdk?.game[what](); } catch { /* nothing in the game depends on it */ }
  }
  loaded(): void { this.tell('loadingStop'); }
  /** For the few moments worth celebrating. */
  happy(): void { this.tell('happytime'); }
  /** Safe to call every frame: the site only hears of changes. */
  play(on: boolean): void {
    if (on === this.playing) return;
    this.playing = on;
    this.tell(on ? 'gameplayStart' : 'gameplayStop');
  }

  /** A break between two battles, in which the site may show an advert. It resolves when the game can go on. */
  pause(): Promise<void> {
    const { sdk } = this;
    if (!sdk) return Promise.resolve();
    return new Promise((done) => {
      const end = (): void => {
        clearTimeout(late);
        this.showing = false;
        this.onQuiet();
        done();
      };
      const late = setTimeout(end, AD_PATIENCE);
      try {
        sdk.ad.requestAd('midgame', {
          adStarted: () => { clearTimeout(late); this.showing = true; this.onQuiet(); },
          adError: end, // also when there is no advert to show
          adFinished: end,
        });
      } catch { end(); }
    });
  }

  /** Where progress is kept: with the player's CrazyGames account, or else on the device. */
  get storage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> { return this.sdk?.data ?? localStorage; }
}
export const portal = new Portal();
