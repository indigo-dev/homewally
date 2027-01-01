/** Days on which the greeting on the dashboard is a different one. */

export type SpecialDay = 'newYear' | 'leapDay' | 'easter' | 'halloween' | 'christmas' | 'newYearsEve';

/** Easter Sunday (Gregorian calendar, Gauss/Meeus). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

export function specialDay(date: Date): SpecialDay | undefined {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 1 && day === 1) return 'newYear';
  if (month === 2 && day === 29) return 'leapDay';
  if (month === 10 && day === 31) return 'halloween';
  if (month === 12 && day >= 24 && day <= 26) return 'christmas';
  if (month === 12 && day === 31) return 'newYearsEve';
  const easter = easterSunday(date.getFullYear());
  const sinceEaster = Math.round((new Date(date.getFullYear(), month - 1, day).getTime() - easter.getTime()) / 86_400_000);
  return sinceEaster === 0 || sinceEaster === 1 ? 'easter' : undefined;
}
