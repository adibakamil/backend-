import { Router } from 'express';
import { config } from '../config.js';
import { query } from '../db.js';
import { asyncHandler, success } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';
import { QUALITY_SELECT, createQuality, mapQuality, requireQuality } from '../services/quality.js';
import { parseInteger } from '../utils.js';

export const qualityRouter = Router();
qualityRouter.use(requireAuth);

/** GET /api/quality-records — Quality Inspector dashboard list. */
qualityRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const clauses = ['1 = 1'];
    const params = [];
    const add = (sql, ...values) => {
      let cursor = 0;
      clauses.push(
        sql.replace(/\?/g, () => {
          params.push(values[cursor++]);
          return `$${params.length}`;
        })
      );
    };
    if (req.query.batchNumber || req.query.batch) add('q.batch_number ILIKE ?', req.query.batchNumber || req.query.batch);
    if (req.query.machine) add('(m.machine_name ILIKE ? OR q.machine_display ILIKE ?)', req.query.machine, req.query.machine);
    if (req.query.plant) add('o.name ILIKE ?', req.query.plant);
    if (req.query.status) add('q.status ILIKE ?', req.query.status);
    if (req.query.search) add('(q.remarks ILIKE ? OR q.parameter ILIKE ? OR q.batch_number ILIKE ?)', `%${req.query.search}%`, `%${req.query.search}%`, `%${req.query.search}%`);

    const where = clauses.join(' AND ');
    const limit = Math.min(Math.max(parseInteger(req.query.limit, 50), 1), config.maxPageSize);
    const offset = Math.max(parseInteger(req.query.offset, 0), 0);
    params.push(limit, offset);
    const result = await query(
      `${QUALITY_SELECT} WHERE ${where} ORDER BY q.inspection_time DESC NULLS LAST LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    const count = await query(
      `SELECT COUNT(*)::int AS total FROM quality_records q
       LEFT JOIN machines m ON m.id = q.machine_id
       LEFT JOIN organizations o ON o.id = m.organization_id
       WHERE ${where}`,
      params.slice(0, params.length - 2)
    );
    return success(res, result.rows.map(mapQuality), { total: count.rows[0]?.total ?? 0, limit, offset });
  })
);

/** POST /api/quality-records — create from the New Quality Inspection Record form. */
qualityRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const record = await createQuality(req.body, req.auth.sub);
    return success(res, record, { created: true }, 201);
  })
);

qualityRouter.get(
  '/:id',
  asyncHandler(async (req, res) => success(res, mapQuality(await requireQuality(req.params.id))))
);

/** GET /api/quality-records/batches — unique batches with quality totals. */
qualityRouter.get(
  '/batches/list',
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT q.batch_number AS batch_number,
              COUNT(*)::int AS inspection_count,
              SUM(q.total_units)::bigint AS total_units,
              SUM(q.rejected_units)::bigint AS rejected_units,
              MAX(q.inspection_time) AS last_inspection
       FROM quality_records q
       WHERE q.batch_number IS NOT NULL
       GROUP BY q.batch_number ORDER BY last_inspection DESC`
    );
    return success(res, result.rows);
  })
);
