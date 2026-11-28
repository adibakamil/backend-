import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

pool.on('error', (error) => {
  console.error('[db] unexpected pool error:', error.message);
});

/** Runs a query and logs slow statements. */
export async function query(text, params = []) {
  const started = Date.now();
  const result = await pool.query(text, params);
  const elapsed = Date.now() - started;
  if (elapsed > 1000) {
    console.warn(`[db] slow query (${elapsed}ms): ${text.slice(0, 160)}`);
  }
  return result;
}

/** Runs a callback inside a transaction. */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Safely quotes a SQL identifier (table/column name). */
export function quoteIdent(identifier) {
  return `"${String(identifier).replaceAll('"', '""')}"`;
}

/** schema.table with safely quoted parts. */
export function quoteTable(table, schema = 'public') {
  return `${quoteIdent(schema)}.${quoteIdent(table)}`;
}

export async function checkConnection() {
  const result = await query('SELECT current_database() AS database, current_user AS username');
  return result.rows[0];
}
