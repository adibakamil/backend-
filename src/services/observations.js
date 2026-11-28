import { query, withTransaction } from '../db.js';
import { badRequest, notFound } from '../errors.js';
import { resolveArea, resolveCategory, resolveMachine, resolvePlant, resolveShift } from './lookups.js';
import {
  ensureEnum,
  formatDisplayTimestamp,
  isoDate,
  OBSERVATION_STATUSES,
  SEVERITIES,
  displayId,
  requireFields,
  UUID_PATTERN
} from '../utils.js';

export const OBSERVATION_SELECT = `
  SELECT oo.*,
         m.machine_name, m.machine_code,
         o.name AS plant_name,
         a.name AS area_name,
         s.name AS shift_name, s.short_name AS shift_short,
         c.name AS category_name,
         u.full_name AS submitted_by
  FROM operator_observations oo
  LEFT JOIN machines m ON m.id = oo.machine_id
  LEFT JOIN organizations o ON o.id = m.organization_id
  LEFT JOIN areas a ON a.id = oo.area_id
  LEFT JOIN shifts s ON s.code = oo.shift_code
  LEFT JOIN observation_categories c ON c.code = oo.category_code
  LEFT JOIN users u ON u.id = oo.user_id
`;

/** Maps a DB row to the exact Observation data class used by the Android app. */
export function mapObservation(row) {
  const occurred = row.observed_at || row.created_at;
  return {
    id: row.display_id || row.id,
    uuid: row.id,
    plant: row.plant_name || 'DRYFTQ Steel Plant',
    area: row.area_name || 'Rolling Mill',
    machine: row.machine_display || row.machine_name || row.machine_code || '',
    shift: row.shift_display || row.shift_short || row.shift_name || 'Morning Shift',
    timestamp: formatDisplayTimestamp(occurred),
    observedAt: isoDate(occurred),
    category: row.category_name || row.observation_type || '',
    categoryCode: row.category_code || null,
    description: row.description || '',
    severity: row.severity || 'MEDIUM',
    status: row.status || 'SUBMITTED',
    hasPhoto: Boolean(row.has_photo),
    hasVideo: Boolean(row.has_video),
    hasAudio: Boolean(row.has_audio),
    audioDuration: row.audio_duration || (row.has_audio ? '00:12' : ''),
    submittedBy: row.submitted_by || null
  };
}

export async function findObservation(identifier) {
  const text = String(identifier).trim();
  const params = [text];
  let sql = `${OBSERVATION_SELECT} WHERE oo.display_id = $1`;
  if (UUID_PATTERN.test(text)) {
    params.push(text);
    sql += ' OR oo.id::text = $2';
  }
  sql += ' LIMIT 1';
  const result = await query(sql, params);
  return result.rows[0] || null;
}

export async function requireObservation(identifier) {
  const row = await findObservation(identifier);
  if (!row) throw notFound(`Observation ${identifier} not found`);
  return row;
}

const TIMELINE_STEPS = [
  { status: 'SUBMITTED', title: 'Submitted by Operator', subtitle: 'Recorded on mobile' },
  { status: 'UNDER_REVIEW', title: 'Reliability Engineer Review', subtitle: 'Assigned to Engineering Lead' },
  { status: 'ACTION_ASSIGNED', title: 'Corrective Work Order', subtitle: 'Maintenance task dispatch' },
  { status: 'RESOLVED', title: 'Resolved & Verified', subtitle: 'Issue closed and verified' }
];

/** Timeline in the exact StatusTimelineStep shape from the frontend. */
export async function getTimeline(observationId) {
  const result = await query(
    `SELECT status, subtitle, note, occurred_at, actor_id
     FROM observation_status_history WHERE observation_id = $1 ORDER BY occurred_at, created_at`,
    [observationId]
  );
  const observation = await query('SELECT status FROM operator_observations WHERE id = $1', [observationId]);
  const currentIndex = OBSERVATION_STATUSES.indexOf(observation.rows[0]?.status || 'SUBMITTED');
  const byStatus = new Map();
  for (const row of result.rows) {
    if (!byStatus.has(row.status)) byStatus.set(row.status, row);
  }

  return TIMELINE_STEPS.map((step, index) => {
    const recorded = byStatus.get(step.status);
    return {
      title: recorded?.title || step.title,
      subtitle: recorded
        ? `${recorded.subtitle || recorded.note || step.subtitle} • ${formatDisplayTimestamp(recorded.occurred_at)}`
        : step.subtitle,
      isCompleted: index < currentIndex,
      isCurrent: index === currentIndex,
      status: step.status,
      occurredAt: isoDate(recorded?.occurred_at)
    };
  });
}

export async function getEvidence(observationId) {
  const result = await query(
    `SELECT id, evidence_type, file_name, file_url, mime_type, size_bytes,
            duration, description, captured_at
     FROM observation_evidence WHERE observation_id = $1 ORDER BY created_at`,
    [observationId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    type: row.evidence_type,
    fileName: row.file_name,
    fileUrl: row.file_url,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    duration: row.duration,
    description: row.description,
    capturedAt: isoDate(row.captured_at)
  }));
}

export async function getDriftAlerts(observationId) {
  const result = await query(
    `SELECT d.id, d.drift_type, d.risk_score, d.severity, d.explanation,
            d.detected_at, d.status, m.machine_name
     FROM drift_alerts d
     LEFT JOIN machines m ON m.id = d.machine_id
     WHERE d.observation_id = $1
     ORDER BY d.detected_at DESC`,
    [observationId]
  );
  const alerts = [];
  for (const row of result.rows) {
    const evidence = await query(
      `SELECT evidence_type, measured_value, baseline_value, deviation, description
       FROM alert_evidence WHERE alert_id = $1 ORDER BY evidence_type`,
      [row.id]
    );
    alerts.push({
      id: row.id,
      title: `Correlated Drift Alert: ${(row.machine_name || '').split(' - ').pop() || 'Machine'}`,
      driftType: row.drift_type,
      riskScore: row.risk_score,
      severity: row.severity,
      explanation: row.explanation,
      detectedAt: isoDate(row.detected_at),
      status: row.status,
      signals: evidence.rows.map((item) => ({
        type: item.evidence_type,
        label: item.description,
        measuredValue: item.measured_value,
        baselineValue: item.baseline_value,
        deviation: item.deviation
      }))
    });
  }
  return alerts;
}

/** Creates an observation from the 4-step wizard payload. */
export async function createObservation(payload, userId) {
  requireFields(payload, ['description', 'machine']);
  if (String(payload.description).length > 500) {
    throw badRequest('description must be at most 500 characters');
  }
  const severity = ensureEnum(payload.severity, SEVERITIES, 'severity', 'MEDIUM');
  const categoryName = String(payload.category || payload.categoryCode || 'Vibration');
  const plantText = payload.plant || 'DRYFTQ Steel Plant';

  const plant = await resolvePlant(plantText);
  const [machine, area, shift, category] = await Promise.all([
    resolveMachine(payload.machine),
    resolveArea(payload.area || 'Rolling Mill', plant?.id),
    resolveShift(payload.shift || 'Morning Shift (08:00 - 16:00)'),
    resolveCategory(categoryName)
  ]);

  const sequence = await query("SELECT nextval('observation_display_seq') AS next_id");
  const id = displayId('OBS', sequence.rows[0].next_id);
  const observedAt = payload.observedAt || payload.timestamp || new Date().toISOString();
  const status = 'SUBMITTED';

  const row = await withTransaction(async (client) => {
    const insert = await client.query(
      `INSERT INTO operator_observations (
         id, machine_id, production_run_id, user_id, observation_type, description, severity,
         observed_at, created_at, display_id, area_id, shift_code, shift_display, category_code,
         machine_display, status, has_photo, has_video, has_audio, audio_duration, agreed_to_submit
       ) VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, now(), $8, $9, $10, $11, $12,
         $13, $14, $15, $16, $17, $18, $19
       ) RETURNING *`,
      [
        machine?.id || null,
        payload.productionRunId || null,
        userId || null,
        category?.name || categoryName,
        payload.description,
        severity,
        observedAt,
        id,
        area?.id || null,
        shift?.code || null,
        payload.shift || shift?.name || 'Morning Shift',
        category?.code || null,
        payload.machine,
        status,
        Boolean(payload.hasPhoto),
        Boolean(payload.hasVideo),
        Boolean(payload.hasAudio),
        payload.audioDuration || '',
        Boolean(payload.agreeToSubmit)
      ]
    );
    await client.query(
      `INSERT INTO observation_status_history (observation_id, status, title, subtitle, actor_id, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        insert.rows[0].id,
        status,
        'Submitted by Operator',
        `Recorded on mobile • ${formatDisplayTimestamp(observedAt)}`,
        userId || null,
        observedAt
      ]
    );
    return insert.rows[0];
  });

  const full = await requireObservation(row.display_id);
  return mapObservation(full);
}

export async function changeStatus(identifier, newStatus, note, actorId) {
  const status = ensureEnum(newStatus, OBSERVATION_STATUSES, 'status');
  const observation = await requireObservation(identifier);
  if (observation.status === status) return mapObservation(observation);

  const titles = {
    SUBMITTED: 'Submitted by Operator',
    UNDER_REVIEW: 'Reliability Engineer Review',
    ACTION_ASSIGNED: 'Corrective Work Order',
    RESOLVED: 'Resolved & Verified'
  };
  await withTransaction(async (client) => {
    await client.query(
      'UPDATE operator_observations SET status = $1 WHERE id = $2',
      [status, observation.id]
    );
    await client.query(
      `INSERT INTO observation_status_history
         (observation_id, status, previous_status, title, subtitle, note, actor_id, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
      [
        observation.id,
        status,
        observation.status,
        titles[status],
        note || titles[status],
        note || null,
        actorId || null
      ]
    );
  });
  return mapObservation(await requireObservation(identifier));
}

export async function addEvidence(identifier, payload, userId) {
  requireFields(payload, ['evidenceType']);
  const observation = await requireObservation(identifier);
  const type = String(payload.evidenceType).toUpperCase();
  if (!['PHOTO', 'VIDEO', 'AUDIO'].includes(type)) {
    throw badRequest('evidenceType must be PHOTO, VIDEO or AUDIO');
  }
  const result = await query(
    `INSERT INTO observation_evidence (
       observation_id, evidence_type, file_name, file_url, mime_type, size_bytes,
       duration, description, captured_at, uploaded_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      observation.id,
      type,
      payload.fileName || null,
      payload.fileUrl || null,
      payload.mimeType || null,
      payload.sizeBytes || null,
      payload.duration || null,
      payload.description || null,
      payload.capturedAt || new Date().toISOString(),
      userId || null
    ]
  );
  const flag = { PHOTO: 'has_photo', VIDEO: 'has_video', AUDIO: 'has_audio' }[type];
  await query(`UPDATE operator_observations SET ${flag} = true WHERE id = $1`, [observation.id]);
  if (type === 'AUDIO' && payload.duration) {
    await query('UPDATE operator_observations SET audio_duration = $1 WHERE id = $2', [
      payload.duration,
      observation.id
    ]);
  }
  return getEvidence(observation.id).then((rows) => rows.find((row) => row.id === result.rows[0].id));
}
