import type { GameDate } from "./types";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 30;
}

export function advanceDate(date: GameDate): GameDate {
  const day = date.day + 1;
  if (day <= daysInMonth(date.year, date.month)) {
    return { year: date.year, month: date.month, day };
  }
  if (date.month === 12) return { year: date.year + 1, month: 1, day: 1 };
  return { year: date.year, month: date.month + 1, day: 1 };
}

export function addDays(date: GameDate, days: number): GameDate {
  let cursor = { ...date };
  for (let i = 0; i < days; i += 1) cursor = advanceDate(cursor);
  return cursor;
}

export function addYears(date: GameDate, years: number): GameDate {
  const year = date.year + years;
  const day = Math.min(date.day, daysInMonth(year, date.month));
  return { year, month: date.month, day };
}

export function compareDate(a: GameDate, b: GameDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function sameDate(a: GameDate, b: GameDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function formatDate(date: GameDate): string {
  return `${date.day} ${MONTHS[date.month - 1]} ${date.year}`;
}

export function formatShortDate(date: GameDate): string {
  const month = String(date.month).padStart(2, "0");
  const day = String(date.day).padStart(2, "0");
  return `${date.year}-${month}-${day}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
