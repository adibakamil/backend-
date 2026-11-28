import { query } from '../db.js';
import { UUID_PATTERN } from '../utils.js';

/** Resolves a name/code/uuid to an existing row, or null when not found. */
export async function resolve(table, value, columns) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  const clauses = [];
  const params = [];

  if (UUID_PATTERN.test(text)) {
    params.push(text);
    clauses.push(`id::text = $${params.length}`);
  }
  for (const column of columns) {
    params.push(text);
    clauses.push(`${column} ILIKE $${params.length}`);
  }
  const result = await query(
    `SELECT * FROM ${table} WHERE ${clauses.join(' OR ')} LIMIT 1`,
    params
  );
  return result.rows[0] || null;
}

export const resolvePlant = (value) => resolve('organizations', value, ['name']);
export const resolveMachine = (value) => resolve('machines', value, ['machine_name', 'machine_code']);
export const resolveArea = (value, organizationId = null) =>
  resolveWhere('areas', value, ['name'], organizationId);
export const resolveShift = (value) => resolve('shifts', value, ['code', 'name', 'short_name']);
export const resolveCategory = (value) => resolve('observation_categories', value, ['code', 'name']);

async function resolveWhere(table, value, columns, organizationId) {
  const row = await resolve(table, value, columns);
  if (!row) return null;
  if (!organizationId || !row.organization_id) return row;
  if (row.organization_id === organizationId) return row;
  const result = await query(
    `SELECT * FROM areas WHERE name ILIKE $1 AND organization_id = $2 LIMIT 1`,
    [String(value), organizationId]
  );
  return result.rows[0] || null;
}

/** Resolves user by employee id, email, or uuid. */
export async function resolveUser(value) {
  return resolve('users', value, ['employee_id', 'email']);
}
