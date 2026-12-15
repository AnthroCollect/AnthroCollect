/**
 * Shared validation and helper functions for AnthroCollect forms
 * These functions can be referenced from ext.json and used in form validation
 */

/**
 * Validates that a date is not in the future
 * @param {string} dateString - ISO date string
 * @returns {boolean} - true if valid (not in future), false otherwise
 */
export function validateDateNotFuture(dateString) {
  if (!dateString) return true; // Empty dates are handled by required validation

  const date = new Date(dateString);
  const today = new Date();
  today.setHours(23, 59, 59, 999); // End of today

  return date <= today;
}

/**
 * Validates that age is within reasonable bounds
 * @param {number} age - Age in years
 * @returns {boolean} - true if valid (0-150), false otherwise
 */
export function validateAgeRange(age) {
  if (age === null || age === undefined) return true;
  return Number.isInteger(age) && age >= 0 && age <= 150;
}

/**
 * Validates that a name field contains at least first and last name
 * @param {string} name - Full name string
 * @returns {boolean} - true if contains at least 2 words, false otherwise
 */
export function validateFullName(name) {
  if (!name) return true; // Empty names handled by required validation
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  return words.length >= 2;
}

/**
 * Calculates age from date of birth
 * @param {string} dateOfBirth - ISO date string
 * @returns {number|null} - Age in years, or null if invalid
 */
export function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;

  const birthDate = new Date(dateOfBirth);
  if (isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/**
 * Formats a date string for display
 * @param {string} dateString - ISO date string
 * @param {string} format - Format string (default: 'YYYY-MM-DD')
 * @returns {string} - Formatted date string
 */
export function formatDate(dateString, format = 'YYYY-MM-DD') {
  if (!dateString) return '';

  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return format.replace('YYYY', year).replace('MM', month).replace('DD', day);
}

// Export all helpers as a default object for easier access
export default {
  validateDateNotFuture,
  validateAgeRange,
  validateFullName,
  calculateAge,
  formatDate,
};
