/** How long until a time in milliseconds, rounded up so it never says zero while there is some left. */
export function left(ends: number): string {
  const hours = Math.ceil((ends - Date.now()) / 3_600_000);
  if (hours <= 1) return 'less than an hour';
  return hours < 48 ? `${hours} hours` : `${Math.ceil(hours / 24)} days`;
}
