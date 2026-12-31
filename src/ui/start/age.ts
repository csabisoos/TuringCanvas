const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const ago = (count: number, unit: string): string =>
  `${count.toString()} ${unit}${count === 1 ? '' : 's'} ago`;

/** When something happened, as one says it: "10 minutes ago", "yesterday", "on 14 October". */
export function ageOf(time: number, now: number): string {
  const age = now - time;
  if (age < MINUTE) return 'just now';
  if (age < HOUR) return ago(Math.floor(age / MINUTE), 'minute');
  const date = new Date(time);
  const today = new Date(now).setHours(0, 0, 0, 0);
  if (time >= today) return ago(Math.floor(age / HOUR), 'hour');
  // Noon is the day before, whatever the clocks did at night.
  if (new Date(today - 12 * HOUR).toDateString() === date.toDateString()) return 'yesterday';
  const isThisYear = date.getFullYear() === new Date(now).getFullYear();
  return `on ${date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  })}`;
}
