import { Router } from 'express';
import { asyncHandler, success } from '../errors.js';
import { getSchema, serializeTable } from '../services/schema.js';

export const metaRouter = Router();

/** GET /api/meta/tables — schema discovery for any frontend. */
metaRouter.get(
  '/tables',
  asyncHandler(async (_req, res) => {
    const schema = await getSchema();
    const tables = [...schema.values()].map(serializeTable);
    return success(res, tables, { count: tables.length });
  })
);

/** GET /api/meta/tables/:table */
metaRouter.get(
  '/tables/:table',
  asyncHandler(async (req, res) => {
    const schema = await getSchema();
    const table = schema.get(req.params.table);
    if (!table) return success(res, null);
    return success(res, serializeTable(table));
  })
);
