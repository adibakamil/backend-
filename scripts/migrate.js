import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { pool, query } from '../src/db.js';

const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../sql');
const passwordHash = bcrypt.hashSync(config.seedPassword, 10);

try {
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) {
    const raw = await readFile(path.join(directory, file), 'utf8');
    const sql = raw.replaceAll('__PASSWORD_HASH__', passwordHash);
    process.stdout.write(`[migrate] applying ${file} ... `);
    await query(sql);
    console.log('done');
  }
  console.log(`[migrate] complete (${files.length} files). Demo login: EMP-4482 / ${config.seedPassword}`);
} catch (error) {
  console.error('[migrate] failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
