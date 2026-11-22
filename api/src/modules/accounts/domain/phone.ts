import { parsePhoneNumberFromString, getCountries, type CountryCode } from 'libphonenumber-js';

/**
 * Phone numbers (REQ-001 BR-3): a country chosen from a list (default TH, +66) plus a number,
 * accepted only when it is a valid number for that country (R7-Q1, R8-Q3). Validation uses
 * libphonenumber-js (design T3). Stored as E.164, e.g. +66812345678.
 */

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'TH';

export function isSupportedCountry(country: string): country is CountryCode {
  return (getCountries() as string[]).includes(country);
}

/** Returns the E.164 form, or null when the number is not valid for the country. */
export function normalisePhone(country: string, number: string): string | null {
  if (!isSupportedCountry(country)) return null;
  const parsed = parsePhoneNumberFromString(number.trim(), country);
  if (!parsed || !parsed.isValid() || parsed.country !== country) return null;
  return parsed.number;
}
