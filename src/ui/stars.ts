import { icon } from './icons';

/** Three stars, the first `n` of them gold. Read out as text, so the caller needs no label. */
export const stars = (n: number, size = 'size-4'): string =>
  `<span class="inline-flex" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => `<i class="star ${size} ${i < n ? '' : 'star-off'}">${icon.star}</i>`).join('')}</span>`;
