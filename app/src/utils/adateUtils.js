/**
 * Simplified adate utilities for AnthroCollect ODE integration
 * Based on ODE Formulus adateUtils but adapted for our use case
 *
 * Adate format: D:DD,M:MM,Y:YYYY (e.g., "D:15,M:06,Y:2024")
 * Storage format: YYYY-MM-DD with uncertainty markers (e.g., "2024-06-15", "2024-06-??")
 */

const NA = 'NS';

/**
 * Converts adate format (D:DD,M:MM,Y:YYYY) to year-first storage format (YYYY-MM-DD)
 * Handles uncertainty markers (NS) by converting them to ??
 */
export function adateToStorageFormat(adate) {
  if (!adate || typeof adate !== 'string') {
    return null;
  }

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(adate) ||
    /^\d{4}-\?\?-\d{2}$/.test(adate) ||
    /^\d{4}-\d{2}-\?\?$/.test(adate) ||
    /^\d{4}-\?\?-\?\?$/.test(adate) ||
    /^\?\?\?\?-\d{2}-\d{2}$/.test(adate)
  ) {
    return adate;
  }

  const upperAdate = adate.toUpperCase();

  const dayMatch = upperAdate.match(/D:(\d+|NS)/);
  const monthMatch = upperAdate.match(/M:(\d+|NS)/);
  const yearMatch = upperAdate.match(/Y:(\d+|NS)/);

  if (!yearMatch) {
    console.warn('Unable to parse year from adate:', adate);
    return null;
  }

  const day = dayMatch && dayMatch[1] !== NA ? dayMatch[1].padStart(2, '0') : '??';
  const month = monthMatch && monthMatch[1] !== NA ? monthMatch[1].padStart(2, '0') : '??';
  const year = yearMatch[1] !== NA ? yearMatch[1] : '????';

  if (year !== '????' && year.length !== 4) {
    console.warn('Invalid year format in adate:', adate);
    return null;
  }

  return `${year}-${month}-${day}`;
}

/**
 * Converts year-first storage format (YYYY-MM-DD) back to adate format (D:DD,M:MM,Y:YYYY)
 */
export function storageFormatToAdate(storageFormat) {
  if (!storageFormat || typeof storageFormat !== 'string') {
    return null;
  }

  const parts = storageFormat.split('-');
  if (parts.length !== 3) {
    console.warn('Invalid storage format:', storageFormat);
    return null;
  }

  const [year, month, day] = parts;

  const dayValue = day === '??' ? NA : parseInt(day, 10).toString();
  const monthValue = month === '??' ? NA : parseInt(month, 10).toString();
  const yearValue = year === '????' ? NA : year;

  return `D:${dayValue},M:${monthValue},Y:${yearValue}`;
}

/**
 * Checks if an adate has uncertainty (unknown parts)
 */
export function hasUncertainty(adate) {
  if (!adate) return true;
  const upperAdate = typeof adate === 'string' ? adate.toUpperCase() : '';
  return upperAdate.indexOf(NA) > -1 || upperAdate.indexOf('??') > -1;
}

/**
 * Checks if year is unknown in an adate
 */
export function yearUnknown(adate) {
  if (!adate) return true;
  const upperAdate = typeof adate === 'string' ? adate.toUpperCase() : '';
  return upperAdate.indexOf(`Y:${NA}`) > -1 || upperAdate.indexOf('????') > -1;
}

/**
 * Checks if month is unknown in an adate
 */
export function monthUnknown(adate) {
  if (!adate) return true;
  const upperAdate = typeof adate === 'string' ? adate.toUpperCase() : '';
  return upperAdate.indexOf(`M:${NA}`) > -1 || upperAdate.split('-')[1] === '??';
}

/**
 * Checks if day is unknown in an adate
 */
export function dayUnknown(adate) {
  if (!adate) return true;
  const upperAdate = typeof adate === 'string' ? adate.toUpperCase() : '';
  return upperAdate.indexOf(`D:${NA}`) > -1 || upperAdate.split('-')[2] === '??';
}

/**
 * Formats an adate for display
 * Shows ?? for unknown parts
 */
export function displayAdate(adate) {
  if (!adate) return 'n/a';

  // Support ISO timestamps (e.g. 2026-04-06T12:48:00.889Z) used by some forms.
  const isoDate = new Date(adate);
  if (!Number.isNaN(isoDate.getTime())) {
    const day = String(isoDate.getDate()).padStart(2, '0');
    const month = String(isoDate.getMonth() + 1).padStart(2, '0');
    const year = isoDate.getFullYear();
    return `${day}/${month}/${year}`;
  }

  const storageFormat = adateToStorageFormat(adate);
  if (!storageFormat) return 'n/a';

  const [year, month, day] = storageFormat.split('-');

  if (day === '??' && month === '??') {
    return `??/??/${year}`;
  } else if (day === '??') {
    return `??/${month}/${year}`;
  } else if (month === '??') {
    return `${day}/??/${year}`;
  } else {
    return `${day}/${month}/${year}`;
  }
}

/**
 * Gets today's date in adate format
 */
export function todayAdate() {
  const today = new Date();
  const day = today.getDate();
  const month = today.getMonth() + 1;
  const year = today.getFullYear();
  return `D:${day},M:${month},Y:${year}`;
}

/**
 * Gets yesterday's date in adate format
 */
export function yesterdayAdate() {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = yesterday.getDate();
  const month = yesterday.getMonth() + 1;
  const year = yesterday.getFullYear();
  return `D:${day},M:${month},Y:${year}`;
}

/**
 * Calculate approximate age from birth date (adate format)
 * Returns approximate age in years, accounting for uncertainty
 */
export function calculateAge(birthDate, referenceDate = null) {
  if (!birthDate) return null;

  const refDate = referenceDate ? new Date(referenceDate) : new Date();
  const birthStorage = adateToStorageFormat(birthDate);

  if (!birthStorage) return null;

  const parts = birthStorage.split('-');
  const [birthYear, birthMonth, birthDay] = parts;

  if (birthYear === '????') {
    return 'Unknown';
  }

  const year = parseInt(birthYear, 10);
  const month = birthMonth === '??' ? 6 : parseInt(birthMonth, 10);
  const day = birthDay === '??' ? 15 : parseInt(birthDay, 10);

  let age = refDate.getFullYear() - year;

  if (birthMonth !== '??' && birthDay !== '??') {
    const birthDateObj = new Date(year, month - 1, day);
    const hasHadBirthday = refDate >= birthDateObj;
    if (!hasHadBirthday) {
      age--;
    }
  }

  if (birthMonth === '??' || birthDay === '??') {
    return `~${age}`;
  }

  return age;
}

/**
 * Legacy compatibility functions for the old adateHelpers interface
 */
export const ageInYears = (adate) => calculateAge(adate);
export const monthUnknownLegacy = (adate) => monthUnknown(adate);
export const dayUnknownLegacy = (adate) => dayUnknown(adate);
