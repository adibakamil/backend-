-- Frontend sample data, mapped into the existing DRYFTQ tables.
-- Password hash is substituted by scripts/migrate.js from SEED_PASSWORD.

INSERT INTO organizations (id, name, description, industry, created_at) VALUES
  ('10000000-0000-4000-8000-000000000001', 'DRYFTQ Steel Plant', 'Primary steel manufacturing facility', 'Steel', now()),
  ('10000000-0000-4000-8000-000000000002', 'DRYFTQ Automotive Hub', 'Automotive components facility', 'Automotive', now()),
  ('10000000-0000-4000-8000-000000000003', 'DRYFTQ Metalworks', 'Metal fabrication facility', 'Metalworking', now()),
  ('10000000-0000-4000-8000-000000000004', 'DRYFTQ Energy Facility', 'Energy and utilities facility', 'Energy', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO areas (id, organization_id, name, description) VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Rolling Mill', 'Hot and cold rolling operations'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Hot Strip Shop', 'Hot strip finishing line'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Blast Furnace', 'Iron making'),
  ('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Continuous Casting', 'Casting operations'),
  ('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Cold Finishing', 'Cold rolling and finishing')
ON CONFLICT (id) DO NOTHING;

INSERT INTO shifts (code, name, short_name, start_time, end_time, sort_order) VALUES
  ('MORNING', 'Morning Shift (08:00 - 16:00)', 'Morning Shift', '08:00', '16:00', 1),
  ('EVENING', 'Evening Shift (16:00 - 00:00)', 'Evening Shift', '16:00', '00:00', 2),
  ('NIGHT', 'Night Shift (00:00 - 08:00)', 'Night Shift', '00:00', '08:00', 3)
ON CONFLICT (code) DO NOTHING;

INSERT INTO observation_categories (code, name, description) VALUES
  ('VIBRATION', 'Vibration', 'Abnormal machine vibration'),
  ('ABNORMAL_NOISE', 'Abnormal Noise', 'Unusual periodic or high pitched noise'),
  ('HYDRAULIC_LEAK', 'Hydraulic Leak', 'Hydraulic fluid leakage'),
  ('BEARING_OVERHEAT', 'Bearing Overheat', 'Elevated bearing temperature'),
  ('ROLLER_MISALIGNMENT', 'Roller Misalignment', 'Roller alignment deviation'),
  ('ELECTRICAL_FLUCTUATION', 'Electrical Fluctuation', 'Power or drive instability')
ON CONFLICT (code) DO NOTHING;

INSERT INTO severity_levels (code, label, sort_order) VALUES
  ('LOW', 'Low', 1),
  ('MEDIUM', 'Medium', 2),
  ('HIGH', 'High', 3),
  ('CRITICAL', 'Critical', 4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO machines (id, organization_id, machine_name, machine_code, machine_type, location, status, installation_date) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Hot Strip Mill - HSM 2', 'HSM-2', 'Rolling Mill', 'Rolling Mill', 'ACTIVE', '2022-01-15'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Hot Strip Mill - HSM 1', 'HSM-1', 'Rolling Mill', 'Rolling Mill', 'ACTIVE', '2021-08-10'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Cold Rolling Mill - CRM 3', 'CRM-3', 'Rolling Mill', 'Cold Finishing', 'ACTIVE', '2023-03-22'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Roughing Mill - RM 1', 'RM-1', 'Rolling Mill', 'Rolling Mill', 'ACTIVE', '2020-11-05'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Slitting Line - SL 2', 'SL-2', 'Slitting', 'Cold Finishing', 'ACTIVE', '2023-06-18'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'Automotive Press Line - AP 1', 'AP-1', 'Press Line', 'Press Shop', 'ACTIVE', '2024-01-09'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', 'Metal Forming Line - MF 1', 'MF-1', 'Forming', 'Forming Shop', 'ACTIVE', '2024-02-14')
ON CONFLICT (id) DO NOTHING;

INSERT INTO roles (id, name, description) VALUES
  ('40000000-0000-4000-8000-000000000001', 'OPERATOR', 'Report machine issues and safety risks'),
  ('40000000-0000-4000-8000-000000000002', 'QUALITY_INSPECTOR', 'Report production quality data'),
  ('40000000-0000-4000-8000-000000000003', 'RELIABILITY_ENGINEER', 'Review observations and assign corrective actions'),
  ('40000000-0000-4000-8000-000000000004', 'ADMIN', 'Full system access')
ON CONFLICT (id) DO NOTHING;

INSERT INTO permissions (id, permission_key, description) VALUES
  ('50000000-0000-4000-8000-000000000001', 'observations.create', 'Create operator observations'),
  ('50000000-0000-4000-8000-000000000002', 'observations.read', 'Read observations'),
  ('50000000-0000-4000-8000-000000000003', 'quality.create', 'Create quality records'),
  ('50000000-0000-4000-8000-000000000004', 'quality.read', 'Read quality records'),
  ('50000000-0000-4000-8000-000000000005', 'alerts.read', 'Read drift alerts'),
  ('50000000-0000-4000-8000-000000000006', 'profile.manage', 'Manage own profile')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002'),
  ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000006'),
  ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003'),
  ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004'),
  ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000005'),
  ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000006')
ON CONFLICT DO NOTHING;

INSERT INTO users (
  id, organization_id, full_name, email, password_hash,
  is_active, is_verified, created_at, updated_at,
  employee_id, job_title, primary_machine_id, shift_code
) VALUES (
  '60000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Shlok Verma',
  'shlok.verma@dryftq.com',
  '__PASSWORD_HASH__',
  true, true, now(), now(),
  'EMP-4482',
  'Senior Plant Technician',
  '20000000-0000-4000-8000-000000000001',
  'MORNING'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_roles (user_id, role_id, assigned_at) VALUES
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', now()),
  ('60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', now())
ON CONFLICT DO NOTHING;

INSERT INTO user_preferences (user_id, active_role_code, offline_sync, push_notifications, haptic_feedback)
VALUES ('60000000-0000-4000-8000-000000000001', 'OPERATOR', true, true, true)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO organization_members (id, organization_id, user_id, role_in_org, joined_at) VALUES
  ('a1000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'EMPLOYEE', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO production_runs (id, machine_id, run_code, product_name, start_time, end_time, operator_id, status) VALUES
  ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'RUN-2025-HSM2-001', 'Hot Rolled Coil - Grade 316L', '2025-11-18 08:00:00+00', '2025-11-18 16:00:00+00', '60000000-0000-4000-8000-000000000001', 'COMPLETED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO operator_observations (
  id, machine_id, production_run_id, user_id, observation_type, description, severity,
  observed_at, created_at, display_id, area_id, shift_code, shift_display,
  category_code, machine_display, status, has_photo, has_video, has_audio,
  audio_duration, agreed_to_submit
) VALUES
  (
    '80000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    'Vibration',
    'Excessive vibration in gearbox area during operation. Harmonic resonance detected near drive pinion.',
    'HIGH', '2025-11-18 09:42:00+00', '2025-11-18 09:42:00+00',
    'OBS-2025-1187', '30000000-0000-4000-8000-000000000001', 'MORNING', 'Morning Shift',
    'VIBRATION', 'HSM 2', 'SUBMITTED', true, false, true, '00:12', true
  ),
  (
    '80000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    '70000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    'Abnormal Noise',
    'High pitched periodic squeal detected on entry table pinch rollers. Potential lubrication issue.',
    'MEDIUM', '2025-11-17 18:20:00+00', '2025-11-17 18:20:00+00',
    'OBS-2025-1186', '30000000-0000-4000-8000-000000000001', 'EVENING', 'Evening Shift',
    'ABNORMAL_NOISE', 'Rolling Mill', 'UNDER_REVIEW', true, false, false, '', true
  ),
  (
    '80000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000002',
    '70000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    'Bearing Overheat',
    'Main drive thrust bearing temperature reached 92°C under full load. Flushed and grease replenished.',
    'HIGH', '2025-11-16 15:15:00+00', '2025-11-16 15:15:00+00',
    'OBS-2025-1185', '30000000-0000-4000-8000-000000000001', 'MORNING', 'Morning Shift',
    'BEARING_OVERHEAT', 'HSM 1', 'RESOLVED', true, false, true, '00:25', true
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO observation_status_history (
  id, observation_id, status, previous_status, title, subtitle, actor_id, occurred_at
) VALUES
  ('a2000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'SUBMITTED', NULL, 'Submitted by Operator', 'Recorded on mobile • 18 Nov, 09:42 AM', '60000000-0000-4000-8000-000000000001', '2025-11-18 09:42:00+00'),
  ('a2000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000002', 'SUBMITTED', NULL, 'Submitted by Operator', 'Recorded on mobile • 17 Nov, 06:20 PM', '60000000-0000-4000-8000-000000000001', '2025-11-17 18:20:00+00'),
  ('a2000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000002', 'UNDER_REVIEW', 'SUBMITTED', 'Reliability Engineer Review', 'Assigned to Engineering Lead', NULL, '2025-11-18 08:10:00+00'),
  ('a2000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000003', 'SUBMITTED', NULL, 'Submitted by Operator', 'Recorded on mobile • 16 Nov, 03:15 PM', '60000000-0000-4000-8000-000000000001', '2025-11-16 15:15:00+00'),
  ('a2000000-0000-4000-8000-000000000005', '80000000-0000-4000-8000-000000000003', 'UNDER_REVIEW', 'SUBMITTED', 'Reliability Engineer Review', 'Assigned to Engineering Lead', NULL, '2025-11-16 17:00:00+00'),
  ('a2000000-0000-4000-8000-000000000006', '80000000-0000-4000-8000-000000000003', 'ACTION_ASSIGNED', 'UNDER_REVIEW', 'Corrective Work Order', 'Maintenance task dispatch', NULL, '2025-11-17 09:00:00+00'),
  ('a2000000-0000-4000-8000-000000000007', '80000000-0000-4000-8000-000000000003', 'RESOLVED', 'ACTION_ASSIGNED', 'Resolved & Verified', 'Sensor resonance normalized', NULL, '2025-11-17 14:30:00+00')
ON CONFLICT (id) DO NOTHING;

INSERT INTO observation_evidence (
  id, observation_id, evidence_type, file_name, file_url, mime_type,
  size_bytes, duration, description, captured_at, uploaded_by
) VALUES
  ('a3000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'PHOTO', 'gearbox_resonance_evidence_01.jpg', '/evidence/gearbox_resonance_evidence_01.jpg', 'image/jpeg', 2516582, NULL, 'Gearbox Pinion Casing (HSM 2)', '2025-11-18 09:41:00+00', '60000000-0000-4000-8000-000000000001'),
  ('a3000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001', 'AUDIO', 'voice_note_00_12.m4a', '/evidence/voice_note_00_12.m4a', 'audio/mp4', NULL, '00:12', 'Operator voice note', '2025-11-18 09:41:30+00', '60000000-0000-4000-8000-000000000001'),
  ('a3000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000003', 'AUDIO', 'voice_note_00_25.m4a', '/evidence/voice_note_00_25.m4a', 'audio/mp4', NULL, '00:25', 'Operator voice note', '2025-11-16 15:14:00+00', '60000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quality_records (
  id, machine_id, production_run_id, total_units, rejected_units, reworked_units,
  inspection_time, recorded_by, display_id, shift_code, shift_display,
  machine_display, batch_number, defect_type, parameter, measured_value, remarks, status
) VALUES
  (
    '90000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '70000000-0000-4000-8000-000000000001',
    1200, 3, 7, '2025-11-18 10:15:00+00',
    '60000000-0000-4000-8000-000000000001',
    'Q-2025-0543', 'MORNING', 'Morning Shift', 'Hot Strip Mill - HSM 2',
    'BATCH-8921', 'Surface Scratches', 'Thickness Uniformity', '3.24 mm (±0.05)',
    'Batch approved with minor buffing required on coil 4.', 'Approved'
  ),
  (
    '90000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003',
    NULL,
    980, 1, 4, '2025-11-17 16:30:00+00',
    '60000000-0000-4000-8000-000000000001',
    'Q-2025-0542', 'EVENING', 'Evening Shift', 'Cold Rolling Mill - CRM 3',
    'BATCH-8919', 'Edge Wave Defect', 'Tensile Yield Strength', '460 MPa',
    'Passed dimensional QA inspection without defects.', 'Approved'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO sensors (
  id, machine_id, sensor_name, sensor_type, unit, sampling_interval, is_active, installed_at
) VALUES
  ('b0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Vibration Sensor - Gearbox', 'VIBRATION', 'mm/s', 60, true, '2024-05-10')
ON CONFLICT (id) DO NOTHING;

INSERT INTO drift_alerts (
  id, machine_id, production_run_id, model_id, drift_type, risk_score, severity,
  explanation, detected_at, status, observation_id
) VALUES (
  'c0000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000001',
  NULL,
  'VIBRATION', 0.86, 'HIGH',
  'Vibration trend on HSM 2 deviates from baseline and correlates with operator observation OBS-2025-1187 and a quality drop on BATCH-8921.',
  '2025-11-18 09:45:00+00',
  'OPEN',
  '80000000-0000-4000-8000-000000000001'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO alert_evidence (
  id, alert_id, sensor_id, evidence_type, measured_value, baseline_value, deviation, description
) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'SENSOR', 4.82, 2.10, 2.72, 'Vibration Sensor'),
  ('b1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', NULL, 'QUALITY', 3.24, 3.00, 0.24, 'Quality Drop'),
  ('b1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', NULL, 'OBSERVATION', 1, 0, 1, 'Your Operator Observation report')
ON CONFLICT (id) DO NOTHING;

INSERT INTO notifications (id, user_id, title, message, is_read, created_at) VALUES
  ('d0000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Correlated Drift Alert: HSM 2', 'High priority vibration drift correlated with your observation OBS-2025-1187.', false, '2025-11-18 09:46:00+00'),
  ('d0000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'Quality batch approved', 'BATCH-8921 passed QA inspection with minor buffing required.', true, '2025-11-18 10:20:00+00')
ON CONFLICT (id) DO NOTHING;

SELECT setval(
  'observation_display_seq',
  GREATEST(
    (SELECT last_value FROM observation_display_seq),
    COALESCE((SELECT MAX(SPLIT_PART(display_id, '-', 3)::integer) FROM operator_observations WHERE display_id LIKE 'OBS-%'), 1187)
  )
);

SELECT setval(
  'quality_display_seq',
  GREATEST(
    (SELECT last_value FROM quality_display_seq),
    COALESCE((SELECT MAX(SPLIT_PART(display_id, '-', 3)::integer) FROM quality_records WHERE display_id LIKE 'Q-%'), 543)
  )
);
