import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { asyncHandler, badRequest, success, unauthorized } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';
import { getProfile } from '../services/profile.js';
import { signToken } from '../middleware/auth.js';
import { requireFields } from '../utils.js';

export const authRouter = Router();

/** POST /api/auth/login — accepts employeeId, employee_id, email or identifier. */
authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const identifier = req.body?.employeeId || req.body?.employee_id || req.body?.email || req.body?.identifier;
    requireFields({ identifier, password: req.body?.password }, ['identifier', 'password']);

    const result = await query(
      `SELECT u.*, p.active_role_code
       FROM users u
       LEFT JOIN user_preferences p ON p.user_id = u.id
       WHERE u.employee_id ILIKE $1 OR u.email ILIKE $1
       LIMIT 1`,
      [String(identifier).trim()]
    );
    const user = result.rows[0];
    const valid = user && (await bcrypt.compare(String(req.body.password), user.password_hash));

    if (user) {
      await query(
        `INSERT INTO login_audit_logs (id, user_id, ip_address, user_agent, login_at, status)
         VALUES (gen_random_uuid(), $1, $2, $3, now(), $4)`,
        [
          user.id,
          req.ip || null,
          req.headers['user-agent'] || null,
          valid && user.is_active ? 'SUCCESS' : 'FAILED'
        ]
      ).catch((error) => console.warn('[auth] audit log skipped:', error.message));
    }

    if (!valid || !user.is_active) {
      throw unauthorized('Invalid employee ID / email or password');
    }

    const token = signToken(user);
    return success(res, {
      token,
      tokenType: 'Bearer',
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      user: await getProfile(user.id)
    });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => success(res, await getProfile(req.auth.sub)))
);

/** Stateless logout; clients discard the token. */
authRouter.post('/logout', requireAuth, (_req, res) => success(res, { loggedOut: true }));

authRouter.get(
  '/roles',
  asyncHandler(async (_req, res) => {
    const result = await query('SELECT name, description FROM roles ORDER BY name');
    return success(
      res,
      result.rows.map((row) => ({ code: row.name, label: titleCase(row.name), description: row.description }))
    );
  })
);

/** PATCH /api/auth/role — role chosen on RoleSelectionScreen / Switch Role. */
authRouter.patch(
  '/role',
  requireAuth,
  asyncHandler(async (req, res) => {
    const role = String(req.body?.role || req.body?.roleCode || '').toUpperCase();
    if (!['OPERATOR', 'QUALITY_INSPECTOR'].includes(role)) {
      throw badRequest('role must be OPERATOR or QUALITY_INSPECTOR');
    }
    const roleRow = await query('SELECT id FROM roles WHERE name = $1 LIMIT 1', [role]);
    if (!roleRow.rows.length) throw badRequest(`Role ${role} is not configured`);

    await withTransaction(async (client) => {
      await client.query('DELETE FROM user_roles WHERE user_id = $1', [req.auth.sub]);
      await client.query('INSERT INTO user_roles (user_id, role_id, assigned_at) VALUES ($1, $2, now())', [
        req.auth.sub,
        roleRow.rows[0].id
      ]);
      await client.query(
        `INSERT INTO user_preferences (user_id, active_role_code) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET active_role_code = EXCLUDED.active_role_code, updated_at = now()`,
        [req.auth.sub, role]
      );
    });

    return success(res, await getProfile(req.auth.sub));
  })
);

authRouter.patch(
  '/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const fields = {
      offlineSync: 'offline_sync',
      pushNotifications: 'push_notifications',
      hapticFeedback: 'haptic_feedback'
    };
    const updates = [];
    const params = [];
    for (const [input, column] of Object.entries(fields)) {
      if (req.body?.[input] !== undefined) {
        params.push(Boolean(req.body[input]));
        updates.push(`${column} = $${params.length}`);
      }
    }
    if (!updates.length) throw badRequest('No supported preference was provided');

    params.push(req.auth.sub);
    await query(
      `INSERT INTO user_preferences (user_id${updates.length ? `, ${Object.keys(fields).filter((key) => req.body?.[key] !== undefined).map((key) => fields[key]).join(', ')}` : ''})
       VALUES ($${params.length}${updates.length ? `, ${updates.map((_, index) => `$${index + 1}`).join(', ')}` : ''})
       ON CONFLICT (user_id) DO UPDATE SET ${updates.join(', ')}, updated_at = now()`,
      params
    );
    return success(res, await getProfile(req.auth.sub));
  })
);

function titleCase(value) {
  return String(value)
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
