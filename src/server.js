import { app } from './app.js';
import { config } from './config.js';
import { checkConnection, pool } from './db.js';

try {
  const info = await checkConnection();
  console.log(`[db] connected to ${info.database} as ${info.username}`);

  const server = app.listen(config.port, () => {
    console.log(`[api] DRYFTQ Central API listening on http://localhost:${config.port}`);
    console.log(`[api] docs: http://localhost:${config.port}/api`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error('[db] connection failed:', error.message);
  await pool.end().catch(() => {});
  process.exit(1);
}
