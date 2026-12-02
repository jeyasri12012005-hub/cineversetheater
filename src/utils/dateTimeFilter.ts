import { ShowSchedule, ShowTime } from '../types';

/**
 * Returns local calendar date in YYYY-MM-DD format (never UTC shifted).
 */
export function getLocalTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns tomorrow's local calendar date in YYYY-MM-DD format.
 */
export function getLocalTomorrowIso(now: Date = new Date()): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return getLocalTodayIso(tomorrow);
}

/**
 * Formats a Date into the long weekday display format used in BookingPage & SeatManagement.
 */
export function formatFullDateString(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/**
 * Parses either YYYY-MM-DD or a full locale date string into a local-midnight Date.
 */
export function parseShowDateToLocalMidnight(dateInput: Date | string): Date | null {
  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return null;
    return new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
  }

  const trimmed = dateInput.trim();
  if (!trimmed) return null;

  // Match ISO YYYY-MM-DD strictly in local time
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const parsed = new Date(year, month, day);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Checks whether two Dates fall on the exact same local calendar day.
 */
export function isSameLocalDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Returns true if the given date is strictly before today's local calendar date.
 */
export function isPastCalendarDate(dateInput: Date | string, now: Date = new Date()): boolean {
  const target = parseShowDateToLocalMidnight(dateInput);
  if (!target) return true;
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return target.getTime() < todayMidnight.getTime();
}

/**
 * Parses showtime strings such as "10:30 AM", "06:45 PM", or "18:45" into minutes since midnight.
 */
export function parseShowTimeToMinutes(timeStr: string): number | null {
  const clean = timeStr.trim().toUpperCase();
  const twelveHourMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(clean);
  if (twelveHourMatch) {
    let hours = Number(twelveHourMatch[1]);
    const minutes = Number(twelveHourMatch[2]);
    const meridiem = twelveHourMatch[3];

    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (meridiem === 'AM') {
      if (hours === 12) hours = 0;
    } else if (meridiem === 'PM') {
      if (hours !== 12) hours += 12;
    }
    return hours * 60 + minutes;
  }

  const twentyFourHourMatch = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (twentyFourHourMatch) {
    const hours = Number(twentyFourHourMatch[1]);
    const minutes = Number(twentyFourHourMatch[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
}

/**
 * Returns true if the show date is in the past OR if the show is today and its start time has already passed.
 */
export function isShowExpired(
  showDate: Date | string,
  showTime: string,
  now: Date = new Date()
): boolean {
  const targetDate = parseShowDateToLocalMidnight(showDate);
  if (!targetDate) return true;

  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (targetDate.getTime() < todayMidnight.getTime()) {
    return true;
  }

  if (targetDate.getTime() === todayMidnight.getTime()) {
    const showMinutes = parseShowTimeToMinutes(showTime);
    if (showMinutes === null) return false;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    return showMinutes <= currentMinutes;
  }

  return false;
}

/**
 * Filters a list of scheduled shows to only upcoming, non-expired shows.
 */
export function filterUpcomingShows(
  shows: ShowSchedule[],
  now: Date = new Date()
): ShowSchedule[] {
  return shows.filter((s) => !isShowExpired(s.showDate, s.showTime, now));
}

/**
 * Finds the initial upcoming date & showtime:
 * uses today if at least one upcoming show remains today; otherwise advances to tomorrow.
 */
export function getFirstUpcomingDateAndTime(
  showTimes: ShowTime[],
  now: Date = new Date(),
  preferredTime?: ShowTime
): {
  dateObj: Date;
  isoDate: string;
  fullDateString: string;
  firstTime: ShowTime;
} {
  const todayObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayFull = formatFullDateString(todayObj);
  const upcomingToday = showTimes.filter((t) => !isShowExpired(todayObj, t.time, now));

  if (upcomingToday.length > 0) {
    const chosen =
      preferredTime && upcomingToday.some((t) => t.time === preferredTime.time)
        ? preferredTime
        : upcomingToday[0];
    return {
      dateObj: todayObj,
      isoDate: getLocalTodayIso(todayObj),
      fullDateString: todayFull,
      firstTime: chosen
    };
  }

  const tomorrowObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const chosenTomorrow =
    preferredTime && showTimes.some((t) => t.time === preferredTime.time)
      ? preferredTime
      : showTimes[0];

  return {
    dateObj: tomorrowObj,
    isoDate: getLocalTodayIso(tomorrowObj),
    fullDateString: formatFullDateString(tomorrowObj),
    firstTime: chosenTomorrow
  };
}
