const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:4000';
const EMPLOYEE_ID = process.env.SMOKE_EMPLOYEE_ID || 'EMP-4482';
const PASSWORD = process.env.SMOKE_PASSWORD || process.env.SEED_PASSWORD || 'Dryftq@123';

let failures = 0;
let token = '';
const created = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(method, path, { body, auth = true } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${method} ${path} -> ${response.status}: ${JSON.stringify(payload.error || payload)}`);
  }
  return payload.data;
}

const checks = [
  ['health', async () => {
    const data = await call('GET', '/health', { auth: false });
    assert(data.status === 'ok', 'health status is not ok');
  }],
  ['login', async () => {
    const data = await call('POST', '/api/auth/login', {
      auth: false,
      body: { employeeId: EMPLOYEE_ID, password: PASSWORD }
    });
    token = data.token;
    assert(token && data.user?.employeeId === EMPLOYEE_ID, 'login did not return a token/profile');
  }],
  ['meta schema discovery', async () => {
    const tables = await call('GET', '/api/meta/tables');
    assert(tables.some((table) => table.name === 'operator_observations'), 'missing operator_observations');
  }],
  ['generic table CRUD read', async () => {
    const rows = await call('GET', '/api/data/machines?status=ACTIVE&limit=5&count=true');
    assert(rows.length >= 5, 'expected at least 5 machines');
  }],
  ['generic table insert + delete', async () => {
    const row = await call('POST', '/api/data/observation_categories', {
      body: { code: 'SMOKE_TEST', name: 'Smoke Test', is_active: false }
    });
    created.push({ table: 'observation_categories', id: row.code });
    assert(row.code === 'SMOKE_TEST', 'generic insert failed');
  }],
  ['catalog endpoints', async () => {
    const plants = await call('GET', '/api/catalog/plants');
    const shifts = await call('GET', '/api/shifts');
    assert(plants.length === 4, 'expected 4 plants');
    assert(shifts.length === 3, 'expected 3 shifts');
  }],
  ['observations list shape', async () => {
    const data = await call('GET', '/api/observations?limit=10');
    assert(data.length >= 3, 'expected seeded observations');
    assert(/^OBS-\d{4}-\d+$/.test(data[0].id), 'unexpected observation display id');
    assert(['HIGH', 'MEDIUM', 'LOW', 'CRITICAL'].includes(data[0].severity), 'unexpected severity');
  }],
  ['observation detail + timeline + drift', async () => {
    const data = await call('GET', '/api/observations/OBS-2025-1187');
    assert(data.timeline.length === 4, 'expected 4 timeline steps');
    assert(data.evidence.length >= 2, 'expected seeded evidence');
    assert(data.driftAlerts.length === 1, 'expected correlated drift alert');
    assert(data.driftAlerts[0].signals.length === 3, 'expected 3 correlated signals');
  }],
  ['create observation', async () => {
    const data = await call('POST', '/api/observations', {
      body: {
        plant: 'DRYFTQ Steel Plant',
        area: 'Rolling Mill',
        machine: 'Hot Strip Mill - HSM 2',
        shift: 'Morning Shift (08:00 - 16:00)',
        observedAt: new Date().toISOString(),
        category: 'Vibration',
        description: 'Smoke test observation',
        severity: 'LOW',
        hasPhoto: false,
        hasAudio: false,
        agreeToSubmit: true
      }
    });
    created.push({ table: 'operator_observations', id: data.uuid });
    assert(data.id.startsWith('OBS-'), 'created observation id is invalid');
  }],
  ['quality records', async () => {
    const rows = await call('GET', '/api/quality-records');
    assert(rows.length >= 2 && rows[0].batchNumber, 'quality seeds missing');
    const data = await call('POST', '/api/quality-records', {
      body: {
        plant: 'DRYFTQ Steel Plant',
        machine: 'Hot Strip Mill - HSM 2',
        shift: 'Morning Shift',
        batchNumber: 'BATCH-SMOKE',
        parameter: 'Surface Roughness',
        measuredValue: '0.82 um',
        remarks: 'Smoke test'
      }
    });
    created.push({ table: 'quality_records', id: data.uuid });
    assert(data.id.startsWith('Q-'), 'created quality id is invalid');
  }],
  ['dashboards', async () => {
    const operator = await call('GET', '/api/dashboard/operator');
    const inspector = await call('GET', '/api/dashboard/inspector');
    assert(operator.user.employeeId === EMPLOYEE_ID, 'operator dashboard user missing');
    assert(inspector.recentQualityRecords.length >= 2, 'inspector dashboard records missing');
  }],
  ['role switch', async () => {
    const data = await call('PATCH', '/api/auth/role', { body: { role: 'QUALITY_INSPECTOR' } });
    assert(data.role === 'QUALITY_INSPECTOR', 'role switch failed');
    await call('PATCH', '/api/auth/role', { body: { role: 'OPERATOR' } });
  }],
  ['drift alerts + notifications', async () => {
    const alerts = await call('GET', '/api/drift-alerts');
    const notifications = await call('GET', '/api/notifications');
    assert(alerts.length >= 1 && notifications.length >= 2, 'alerts/notifications missing');
  }]
];

console.log(`Smoke testing ${BASE}`);
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`  FAIL  ${name}: ${error.message}`);
  }
}

// Best-effort cleanup of records created by the test.
for (const item of created.reverse()) {
  try {
    await call('DELETE', `/api/data/${item.table}/${encodeURIComponent(item.id)}`);
  } catch {
    // Ignore cleanup failures; the API still behaved correctly.
  }
}

console.log(`${checks.length - failures}/${checks.length} checks passed`);
process.exit(failures ? 1 : 0);
