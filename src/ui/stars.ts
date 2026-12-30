import type { Level } from '../game/levels';
import { t } from '../i18n';
import { icon } from './icons';

/** Three stars, the first `n` of them won. Each level has a colour of its own. Read out as text, so the caller needs no label. */
export const stars = (n: number, size = 'size-4', level: Level = 1): string =>
  `<span class="inline-flex stars-${level}" role="img" aria-label="${t('{0} of 3 stars', n)}">${[0, 1, 2].map((i) => `<i class="star ${size} ${i < n ? '' : 'star-off'}">${icon.star}</i>`).join('')}</span>`;
