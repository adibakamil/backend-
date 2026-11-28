import { query } from '../db.js';
import { badRequest, notFound } from '../errors.js';
import { resolveMachine, resolvePlant, resolveShift } from './lookups.js';
import { displayId, formatDisplayTimestamp, isoDate, requireFields } from '../utils.js';

export const QUALITY_SELECT = `
  SELECT q.*,
         m.machine_name, m.machine_code,
         o.name AS plant_name,
         s.name AS shift_name, s.short_name AS shift_short,
         u.full_name AS recorded_by_name
  FROM quality_records q
  LEFT JOIN machines m ON m.id = q.machine_id
  LEFT JOIN organizations o ON o.id = m.organization_id
  LEFT JOIN shifts s ON s.code = q.shift_code
  LEFT JOIN users u ON u.id = q.recorded_by
`;

/** Maps a DB row to the exact QualityRecord data class used by the Android app. */
export function mapQuality(row) {
  return {
    id: row.display_id || row.id,
    uuid: row.id,
    plant: row.plant_name || 'DRYFTQ Steel Plant',
    machine: row.machine_display || row.machine_name || row.machine_code || '',
    shift: row.shift_display || row.shift_short || row.shift_name || 'Morning Shift',
    batchNumber: row.batch_number || '',
    defectType: row.defect_type || '',
    parameter: row.parameter || '',
    measuredValue: row.measured_value || '',
    remarks: row.remarks || '',
    timestamp: formatDisplayTimestamp(row.inspection_time),
    inspectedAt: isoDate(row.inspection_time),
    status: row.status || 'Approved',
    totalUnits: row.total_units,
    rejectedUnits: row.rejected_units,
    reworkedUnits: row.reworked_units,
    recordedBy: row.recorded_by_name || null
  };
}

export async function findQuality(identifier) {
  const text = String(identifier).trim();
  const result = await query(
    `${QUALITY_SELECT} WHERE q.display_id = $1 OR q.id::text = $1 LIMIT 1`,
    [text]
  );
  return result.rows[0] || null;
}

export async function requireQuality(identifier) {
  const row = await findQuality(identifier);
  if (!row) throw notFound(`Quality record ${identifier} not found`);
  return row;
}

/** Creates a quality record from NewQualityRecordScreen payload. */
export async function createQuality(payload, userId) {
  const batchNumber =
    payload.batchNumber || payload.batchId || payload.batch_number || payload.productBatchId;
  requireFields({ batchNumber, parameter: payload.parameter, measuredValue: payload.measuredValue }, [
    'batchNumber',
    'parameter',
    'measuredValue'
  ]);

  const [plant, machine, shift] = await Promise.all([
    resolvePlant(payload.plant || 'DRYFTQ Steel Plant'),
    resolveMachine(payload.machine || 'Hot Strip Mill - HSM 2'),
    resolveShift(payload.shift || 'Morning Shift (08:00 - 16:00)')
  ]);
  const sequence = await query("SELECT nextval('quality_display_seq') AS next_id");
  const id = displayId('Q', sequence.rows[0].next_id);
  const inspectedAt = payload.timestamp || payload.inspectionTime || new Date().toISOString();

  const result = await query(
    `INSERT INTO quality_records (
       id, machine_id, production_run_id, total_units, rejected_units, reworked_units,
       inspection_time, recorded_by, display_id, shift_code, shift_display,
       machine_display, batch_number, defect_type, parameter, measured_value, remarks, status
     ) VALUES (
       gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
       $11, $12, $13, $14, $15, $16, $17
     ) RETURNING display_id`,
    [
      machine?.id || null,
      payload.productionRunId || null,
      payload.totalUnits ?? null,
      payload.rejectedUnits ?? 0,
      payload.reworkedUnits ?? 0,
      inspectedAt,
      userId || null,
      id,
      shift?.code || null,
      payload.shift || shift?.name || 'Morning Shift',
      payload.machine || machine?.machine_name || '',
      batchNumber,
      payload.defectType || null,
      payload.parameter,
      payload.measuredValue,
      payload.remarks || '',
      payload.status || 'Approved'
    ]
  );
  return mapQuality(await requireQuality(result.rows[0].display_id));
}
