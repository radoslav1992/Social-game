import { BOARDS, isBossWave } from '../game/boards';
import { daily, STREAK_PRIZE, type Streak } from '../game/daily';
import { locale, t, tn } from '../i18n';

/** A day's result to send to friends, with a brick for each wave cleared and a red one for each boss. */
export function dailyResult(day: number, waves: number, { days, last }: Streak): string {
  const { board, twist } = daily(day);
  const date = new Date(day * 86_400_000).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const bricks = Array.from({ length: waves }, (_, i) => `${i && i % 10 === 0 ? '\n' : ''}${isBossWave(i + 1) ? '🟥' : '🟦'}`).join('');
  return [
    t('Toybox Bastion daily, {0}', date),
    `${t(twist.name)}, ${t(BOARDS[board].name)}: ${tn(waves, '{0} wave', '{0} waves')}`,
    ...(bricks ? [bricks] : []),
    ...(last === day && days > 1 ? [t('{0} days in a row', days)] : []),
  ].join('\n');
}

/** What the end of a daily challenge says about days in a row. Nothing, until a wave of that day has been cleared. */
export function streakLine({ days, last }: Streak, day: number | null): string {
  if (last !== day || !days) return '';
  const { every, diamonds } = STREAK_PRIZE;
  if (days % every === 0) return ` ${t('That is {0} days in a row, which pays {1} extra diamonds.', days, diamonds)}`;
  const next = Math.ceil(days / every) * every;
  return ` ${days === 1 ? t('Come back tomorrow to start a streak. Day {0} pays {1} diamonds.', next, diamonds) : t('That is {0} days in a row. Day {1} pays {2} diamonds.', days, next, diamonds)}`;
}
