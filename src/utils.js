import { badRequest } from './errors.js';

/** Picks only the listed keys that are present in the source object. */
export function pick(source, keys) {
  const result = {};
  for (const key of keys) {
    if (source && Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

export function requireFields(body, fields) {
  const missing = fields.filter(
    (field) => body?.[field] === undefined || body[field] === null || body[field] === ''
  );
  if (missing.length) {
    throw badRequest(`Missing required field(s): ${missing.join(', ')}`, { missing });
  }
}

export function parseInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Matches the frontend display format, e.g. "18 Nov, 09:42 AM". */
export function formatDisplayTimestamp(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const day = `${date.getUTCDate()}`.padStart(2, '0');
  const month = date.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  let hours = date.getUTCHours();
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const minutes = `${date.getUTCMinutes()}`.padStart(2, '0');
  return `${day} ${month}, ${`${hours}`.padStart(2, '0')}:${minutes} ${suffix}`;
}

export function isoDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function displayId(prefix, sequence) {
  return `${prefix}-${new Date().getUTCFullYear()}-${String(sequence).padStart(4, '0')}`;
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const OBSERVATION_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'ACTION_ASSIGNED', 'RESOLVED'];
export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export function ensureEnum(value, allowed, fieldName, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).toUpperCase().replaceAll(' ', '_');
  if (!allowed.includes(normalized)) {
    throw badRequest(`${fieldName} must be one of: ${allowed.join(', ')}`);
  }
  return normalized;
}
