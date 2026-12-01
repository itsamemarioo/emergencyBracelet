// Small helpers that check request data and turn mistakes into clear 400 errors.
// Each helper returns the cleaned value, or null for an optional value that was not sent.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);

const isMissing = (value) => value === undefined || value === null;

export function requireObject(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object, sent with header Content-Type: application/json');
  }
  return body;
}

export function optionalInt(value, name, min, max) {
  if (isMissing(value)) return null;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw badRequest(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function requiredInt(value, name, min, max) {
  if (isMissing(value)) throw badRequest(`${name} is required`);
  return optionalInt(value, name, min, max);
}

export function optionalNumber(value, name, min, max) {
  if (isMissing(value)) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw badRequest(`${name} must be a number between ${min} and ${max}`);
  }
  return value;
}

export function optionalString(value, name, maxLength) {
  if (isMissing(value)) return null;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw badRequest(`${name} must be a string of at most ${maxLength} characters`);
  }
  return value;
}

export function requiredString(value, name, maxLength) {
  if (isMissing(value) || value === '') throw badRequest(`${name} is required`);
  return optionalString(value, name, maxLength);
}

export function requiredOneOf(value, name, allowed) {
  if (!allowed.includes(value)) {
    throw badRequest(`${name} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

// ISO 8601 with an explicit time zone: "2026-11-29T10:55:00Z" or "...+03:00".
// Without a zone JavaScript would guess local time, and the same string would mean
// different moments on different computers, so we refuse it.
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export function optionalTimestamp(value, name) {
  if (isMissing(value) || value === '') return null;
  const date = typeof value === 'string' && TIMESTAMP_PATTERN.test(value) ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw badRequest(`${name} must be an ISO 8601 timestamp with a time zone, e.g. 2026-11-29T10:55:00Z`);
  }
  return date;
}

// In a URL a "+" means a space, so "?from=2026-11-29T10:00:00+03:00" arrives with a space
// instead of "+". We put the "+" back so both encoded and unencoded forms work.
export function queryTimestamp(value, name) {
  const fixed = typeof value === 'string' ? value.replace(/ (\d{2}:\d{2})$/, '+$1') : value;
  return optionalTimestamp(fixed, name);
}

// Query string values always arrive as text, e.g. "?patient_id=1" gives "1".
export function queryInt(value, name, min, max) {
  if (isMissing(value) || value === '') return null;
  if (!/^\d+$/.test(value)) throw badRequest(`${name} must be an integer between ${min} and ${max}`);
  return optionalInt(Number(value), name, min, max);
}
