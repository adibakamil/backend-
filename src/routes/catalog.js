import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, success } from '../errors.js';

export const catalogRouter = Router();

/** GET /api/catalog/plants (alias: /api/plants) — backed by organizations. */
async function plants(_req, res) {
  const result = await query(
    `SELECT o.id, o.name, o.description, o.industry,
            (SELECT COUNT(*)::int FROM machines m WHERE m.organization_id = o.id) AS machine_count
     FROM organizations o ORDER BY o.name`
  );
  return success(res, result.rows);
}

async function areas(req, res) {
  const params = [];
  const where = [];
  if (req.query.plantId || req.query.plant) {
    params.push(req.query.plantId || req.query.plant);
    where.push(`(a.organization_id::text = $${params.length} OR o.name ILIKE $${params.length})`);
  }
  const result = await query(
    `SELECT a.id, a.name, a.description, a.organization_id, o.name AS plant_name
     FROM areas a LEFT JOIN organizations o ON o.id = a.organization_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY a.name`,
    params
  );
  return success(res, result.rows);
}

async function machines(req, res) {
  const params = [];
  const where = [];
  if (req.query.plantId || req.query.plant) {
    params.push(req.query.plantId || req.query.plant);
    where.push(`(m.organization_id::text = $${params.length} OR o.name ILIKE $${params.length})`);
  }
  if (req.query.areaId) {
    params.push(req.query.areaId);
    where.push(`m.location ILIKE (SELECT name FROM areas WHERE id::text = $${params.length})`);
  }
  const result = await query(
    `SELECT m.id, m.machine_name AS name, m.machine_code AS code, m.machine_type,
            m.location, m.status, m.organization_id, o.name AS plant_name
     FROM machines m LEFT JOIN organizations o ON o.id = m.organization_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY m.machine_name`,
    params
  );
  return success(res, result.rows);
}

async function shifts(_req, res) {
  const result = await query(
    'SELECT code, name, short_name, start_time::text AS start_time, end_time::text AS end_time FROM shifts ORDER BY sort_order'
  );
  return success(res, result.rows);
}

async function categories(_req, res) {
  const result = await query(
    'SELECT code, name, description, is_active FROM observation_categories ORDER BY name'
  );
  return success(res, result.rows);
}

async function severities(_req, res) {
  const result = await query('SELECT code, label, sort_order FROM severity_levels ORDER BY sort_order');
  return success(res, result.rows);
}

catalogRouter.get('/plants', asyncHandler(plants));
catalogRouter.get('/areas', asyncHandler(areas));
catalogRouter.get('/machines', asyncHandler(machines));
catalogRouter.get('/shifts', asyncHandler(shifts));
catalogRouter.get('/observation-categories', asyncHandler(categories));
catalogRouter.get('/categories', asyncHandler(categories));
catalogRouter.get('/severities', asyncHandler(severities));

/** Exposed so app.js can mount short aliases like GET /api/plants. */
export const catalogHandlers = { plants, areas, machines, shifts, categories, severities };
