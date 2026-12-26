// The "hero" video: a hero beats every boss's trick while the towers fire. Cut to its music, which bursts in at 5.0 s.
/** Beats after the music comes in, 123.9 a minute. */
const beat = (n) => 5 + (n * 60) / 123.9
const CUTS = [0, 2.35, 5, beat(4), beat(5), beat(6), beat(7), beat(10), beat(13), beat(15.5), beat(21), beat(26), 22.6]
const NAMES = ['build', 'wait', 'hero', 'rex', 'snowbot', 'cosmo', 'dash', 'duck', 'crab', 'saucer', 'finish', 'end']
module.exports = {
  LENGTH: 22.6,
  /** When the narration starts. */
  VOICE: 0.35,
  /** The narration, a phrase at a time. The sign at the end stands in for the last words. */
  WORDS: ['Most tower defense games?', 'You build…', 'and you wait.', 'Not this one!', 'Here, YOU are the hero.', 'Dash through the crowd.', "Burst the boss's bubble.", 'Dig up the crab.', 'And stop the saucer,', 'before it jumps!', 'Then let your toys', 'finish the job.'],
  FLASH: 5,
  /** The letters land on "Toybox", the address on "Free", and it bounces on the music's last beat. */
  SIGN: { title: ['Toybox', 'Bastion'], url: 'toyboxbastion.com', at: beat(27), urlAt: 19.72, hit: beat(32) },
  /** Most tower defense games are grey. */
  LOOK: "hue=s=0.18:b=-0.4:enable='lt(t,5)'",
  GAIN: { voice: 1.25, music: 0.62, game: 0.5 },
  /** Extra sounds: which, the moment it lands, how loud. PEAKS is how far into the file it lands. */
  PEAKS: { impact: 0.26, whoosh: 0.18, sparkle: 0.01 },
  EFFECTS: [['impact', 5, 0.75], ...[4, 5, 6].map((n) => ['whoosh', beat(n), 0.45]), ...[7, 10, 13, 15.5, 21, 26].map((n) => ['whoosh', beat(n), 0.7]), ['sparkle', beat(27), 0.6], ['sparkle', beat(32), 0.7]],
  /** The shots that make the silent loop for the website. */
  LOOP: ['dash', 'duck', 'crab', 'saucer', 'finish'],
  SHOTS: NAMES.map((name, i) => ({ name, from: CUTS[i], to: CUTS[i + 1] })),
}
