// Leaderboard names are put together from these lists, never typed. That keeps real names, insults
// and links off a page anyone can read. Every pair has to be harmless, so check new words against all.
const FIRST = [
  'Brave', 'Breezy', 'Bright', 'Bouncy', 'Calm', 'Cheery', 'Clever', 'Cosy', 'Dapper', 'Daring', 'Dizzy', 'Eager', 'Fancy', 'Fuzzy', 'Gentle', 'Giddy',
  'Happy', 'Jolly', 'Kind', 'Lucky', 'Merry', 'Mighty', 'Nimble', 'Patient', 'Plucky', 'Quick', 'Quiet', 'Shiny', 'Sleepy', 'Snappy', 'Sunny', 'Witty',
];
const SECOND = [
  'Badger', 'Balloon', 'Bear', 'Biscuit', 'Button', 'Dragon', 'Drum', 'Falcon', 'Fox', 'Gecko', 'Hedgehog', 'Kite', 'Koala', 'Lantern', 'Marble', 'Moose',
  'Otter', 'Owl', 'Panda', 'Parrot', 'Penguin', 'Pirate', 'Puffin', 'Puzzle', 'Robot', 'Rocket', 'Teapot', 'Tiger', 'Tortoise', 'Trumpet', 'Walrus', 'Wizard',
];
const from = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** For example "Brave Otter 42". The lists allow about 92,000. */
export const randomNickname = (): string => `${from(FIRST)} ${from(SECOND)} ${10 + Math.floor(Math.random() * 90)}`;

export function isNickname(name: string): boolean {
  const [first, second, number, ...rest] = name.split(' ');
  return !rest.length && FIRST.includes(first) && SECOND.includes(second) && /^[1-9]\d$/.test(number ?? '');
}
