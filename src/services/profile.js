import { query } from '../db.js';
import { notFound } from '../errors.js';

const PROFILE_SQL = `
  SELECT u.id, u.employee_id, u.full_name, u.email, u.job_title,
         u.is_active, u.is_verified, u.created_at,
         o.name AS plant_name, o.id AS plant_id,
         m.machine_name AS primary_line, m.machine_code AS primary_line_code,
         s.name AS shift_schedule, s.code AS shift_code,
         p.active_role_code, p.offline_sync, p.push_notifications, p.haptic_feedback
  FROM users u
  LEFT JOIN organizations o ON o.id = u.organization_id
  LEFT JOIN machines m ON m.id = u.primary_machine_id
  LEFT JOIN shifts s ON s.code = u.shift_code
  LEFT JOIN user_preferences p ON p.user_id = u.id
  WHERE u.id = $1
  LIMIT 1
`;

/** Single profile representation shared by /auth/me and /users/me. */
export async function getProfile(userId) {
  const result = await query(PROFILE_SQL, [userId]);
  const row = result.rows[0];
  if (!row) throw notFound('User not found');

  const rolesResult = await query(
    `SELECT r.name, r.description FROM roles r
     JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = $1 ORDER BY r.name`,
    [userId]
  );

  return {
    id: row.id,
    employeeId: row.employee_id,
    name: row.full_name,
    email: row.email,
    jobTitle: row.job_title,
    plant: row.plant_name,
    plantId: row.plant_id,
    primaryLine: row.primary_line,
    primaryLineCode: row.primary_line_code,
    shiftSchedule: row.shift_schedule,
    shiftCode: row.shift_code,
    role: row.active_role_code || rolesResult.rows[0]?.name || 'OPERATOR',
    roles: rolesResult.rows.map((role) => role.name),
    roleDescriptions: rolesResult.rows.reduce((acc, role) => {
      acc[role.name] = role.description;
      return acc;
    }, {}),
    isActive: row.is_active,
    isVerified: row.is_verified,
    preferences: {
      offlineSync: row.offline_sync ?? true,
      pushNotifications: row.push_notifications ?? true,
      hapticFeedback: row.haptic_feedback ?? true
    }
  };
}
