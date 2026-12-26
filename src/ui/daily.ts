import { BOARDS, isBossWave } from '../game/boards';
import { daily, STREAK_PRIZE, type Streak } from '../game/daily';

/** A day's result to send to friends, with a brick for each wave cleared and a red one for each boss. */
export function dailyResult(day: number, waves: number, { days, last }: Streak): string {
  const { board, twist } = daily(day);
  const date = new Date(day * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const bricks = Array.from({ length: waves }, (_, i) => `${i && i % 10 === 0 ? '\n' : ''}${isBossWave(i + 1) ? '🟥' : '🟦'}`).join('');
  return [
    `Toybox Bastion daily, ${date}`,
    `${twist.name}, ${BOARDS[board].name}: ${waves} ${waves === 1 ? 'wave' : 'waves'}`,
    ...(bricks ? [bricks] : []),
    ...(last === day && days > 1 ? [`${days} days in a row`] : []),
  ].join('\n');
}

/** What the end of a daily challenge says about days in a row. Nothing, until a wave of that day has been cleared. */
export function streakLine({ days, last }: Streak, day: number | null): string {
  if (last !== day || !days) return '';
  const { every, diamonds } = STREAK_PRIZE;
  if (days % every === 0) return ` That is ${days} days in a row, which pays ${diamonds} extra diamonds.`;
  return ` ${days === 1 ? 'Come back tomorrow to start a streak' : `That is ${days} days in a row`}. Day ${Math.ceil(days / every) * every} pays ${diamonds} diamonds.`;
}
