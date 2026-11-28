import { Router } from 'express';
import { config } from '../config.js';
import { pool, quoteIdent, quoteTable, query, withTransaction } from '../db.js';
import { asyncHandler, badRequest, notFound, success } from '../errors.js';
import { requireApiKey } from '../middleware/auth.js';
import { assertColumn, assertTable, primaryKeyOf } from '../services/schema.js';
import { parseInteger } from '../utils.js';

export const dataRouter = Router();
dataRouter.use(requireApiKey);

const RESERVED_PARAMS = new Set(['select', 'sort', 'limit', 'offset', 'count', 'search']);
const SENSITIVE_COLUMNS = new Set(['password_hash', 'token_hash']);

function buildWhere(table, queryParams) {
  const clauses = [];
  const params = [];

  for (const [key, rawValue] of Object.entries(queryParams)) {
    if (RESERVED_PARAMS.has(key)) continue;
    assertColumn(table, key);
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    if (values.length === 1 && ['null', 'NULL'].includes(String(values[0]))) {
      clauses.push(`${quoteIdent(key)} IS NULL`);
      continue;
    }
    const placeholders = values.map((value) => {
      params.push(value);
      return `$${params.length}`;
    });
    clauses.push(
      values.length > 1
        ? `${quoteIdent(key)} IN (${placeholders.join(', ')})`
        : `${quoteIdent(key)} = ${placeholders[0]}`
    );
  }

  if (queryParams.search) {
    const term = `%${String(queryParams.search)}%`;
    const searchable = [...table.columns.values()]
      .filter((column) => ['text', 'character varying'].includes(column.dataType))
      .filter((column) => !SENSITIVE_COLUMNS.has(column.name));
    if (searchable.length) {
      params.push(term);
      clauses.push(
        `(${searchable.map((column) => `${quoteIdent(column.name)} ILIKE $${params.length}`).join(' OR ')})`
      );
    }
  }

  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function buildOrder(table, sortParam) {
  if (!sortParam) {
    const pk = primaryKeyOf(table);
    return `ORDER BY ${quoteIdent(pk)} DESC`;
  }
  const items = String(sortParam)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const descending = item.startsWith('-');
      const name = descending ? item.slice(1) : item;
      assertColumn(table, name);
      return `${quoteIdent(name)} ${descending ? 'DESC' : 'ASC'}`;
    });
  return items.length ? `ORDER BY ${items.join(', ')}` : '';
}

function sanitizeRow(row) {
  if (!row) return row;
  const output = { ...row };
  for (const column of SENSITIVE_COLUMNS) {
    if (column in output) output[column] = '[REDACTED]';
  }
  return output;
}

function assertWritableColumns(table, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object');
  }
  const entries = Object.entries(body);
  if (!entries.length) throw badRequest('Request body is empty');
  for (const [key] of entries) {
    assertColumn(table, key);
    if (SENSITIVE_COLUMNS.has(key)) {
      throw badRequest(`Column "${key}" is protected by the API layer`);
    }
  }
  return entries;
}

function buildInsert(table, body) {
  const entries = assertWritableColumns(table, body);
  const columns = entries.map(([key]) => quoteIdent(key));
  const placeholders = entries.map((_, index) => `$${index + 1}`);
  return {
    sql: `INSERT INTO ${quoteTable(table.name)} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
    params: entries.map(([, value]) => value)
  };
}

/**
 * GET /api/data/:table
 * Generic, schema-aware table listing. Filters are plain query parameters:
 * /api/data/machines?status=ACTIVE&search=HSM&sort=-created_at&limit=10
 */
dataRouter.get(
  '/:table',
  asyncHandler(async (req, res) => {
    const table = await assertTable(req.params.table);
    const limit = Math.min(Math.max(parseInteger(req.query.limit, 50), 1), config.maxPageSize);
    const offset = Math.max(parseInteger(req.query.offset, 0), 0);
    const { sql: where, params } = buildWhere(table, req.query);

    const selection = req.query.select
      ? String(req.query.select)
          .split(',')
          .map((name) => quoteIdent(assertColumn(table, name.trim()).name))
          .join(', ')
      : '*';

    const order = buildOrder(table, req.query.sort);
    params.push(limit);
    const limitPlaceholder = `$${params.length}`;
    params.push(offset);
    const offsetPlaceholder = `$${params.length}`;

    const result = await query(
      `SELECT ${selection} FROM ${quoteTable(table.name)} ${where} ${order} LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
      params
    );

    let total = null;
    if (String(req.query.count).toLowerCase() === 'true') {
      const count = await query(
        `SELECT COUNT(*)::int AS total FROM ${quoteTable(table.name)} ${where}`,
        params.slice(0, params.length - 2)
      );
      total = count.rows[0]?.total ?? 0;
    }

    return success(
      res,
      result.rows.map(sanitizeRow),
      { table: table.name, limit, offset, total }
    );
  })
);

/** GET /api/data/:table/:id — lookup by primary key (also accepts display-style text ids). */
dataRouter.get(
  '/:table/:id',
  asyncHandler(async (req, res) => {
    const table = await assertTable(req.params.table);
    const pk = primaryKeyOf(table);
    const pkColumn = table.columns.get(pk);
    const rawId = req.params.id;
    let id = rawId;
    if (['bigint', 'integer'].includes(pkColumn.dataType)) {
      id = parseInteger(rawId, NaN);
      if (!Number.isFinite(id)) throw badRequest('Invalid numeric id');
    }
    const result = await query(
      `SELECT * FROM ${quoteTable(table.name)} WHERE ${quoteIdent(pk)} = $1 LIMIT 1`,
      [id]
    );
    if (!result.rows.length) throw notFound(`${table.name} row ${rawId} not found`);
    return success(res, sanitizeRow(result.rows[0]));
  })
);

/** POST /api/data/:table — insert one row, or an array of rows in one transaction. */
dataRouter.post(
  '/:table',
  asyncHandler(async (req, res) => {
    const table = await assertTable(req.params.table);
    if (Array.isArray(req.body)) {
      if (!req.body.length) throw badRequest('Request body array is empty');
      const rows = await withTransaction(async (client) => {
        const inserted = [];
        for (const item of req.body) {
          const statement = buildInsert(table, item);
          const result = await client.query(statement.sql, statement.params);
          inserted.push(sanitizeRow(result.rows[0]));
        }
        return inserted;
      });
      return success(res, rows, { table: table.name, inserted: rows.length }, 201);
    }
    const statement = buildInsert(table, req.body);
    const result = await query(statement.sql, statement.params);
    return success(res, sanitizeRow(result.rows[0]), { table: table.name, inserted: 1 }, 201);
  })
);

/** PATCH /api/data/:table/:id — update only existing, non-sensitive columns. */
dataRouter.patch(
  '/:table/:id',
  asyncHandler(async (req, res) => {
    const table = await assertTable(req.params.table);
    const pk = primaryKeyOf(table);
    const pkColumn = table.columns.get(pk);
    const entries = assertWritableColumns(table, req.body);
    let id = req.params.id;
    if (['bigint', 'integer'].includes(pkColumn.dataType)) {
      id = parseInteger(id, NaN);
      if (!Number.isFinite(id)) throw badRequest('Invalid numeric id');
    }
    const assignments = entries.map(
      ([key], index) => `${quoteIdent(key)} = $${index + 1}`
    );
    const params = entries.map(([, value]) => value);
    params.push(id);
    const result = await query(
      `UPDATE ${quoteTable(table.name)} SET ${assignments.join(', ')} WHERE ${quoteIdent(pk)} = $${params.length} RETURNING *`,
      params
    );
    if (!result.rows.length) throw notFound(`${table.name} row ${req.params.id} not found`);
    return success(res, sanitizeRow(result.rows[0]), { table: table.name, updated: 1 });
  })
);

/** DELETE /api/data/:table/:id */
dataRouter.delete(
  '/:table/:id',
  asyncHandler(async (req, res) => {
    const table = await assertTable(req.params.table);
    const pk = primaryKeyOf(table);
    const result = await query(
      `DELETE FROM ${quoteTable(table.name)} WHERE ${quoteIdent(pk)} = $1 RETURNING *`,
      [req.params.id]
    );
    if (!result.rows.length) throw notFound(`${table.name} row ${req.params.id} not found`);
    return success(res, sanitizeRow(result.rows[0]), { table: table.name, deleted: 1 });
  })
);

/** Exported for other routes that need safe identifier quoting. */
export { quoteIdent, pool };
