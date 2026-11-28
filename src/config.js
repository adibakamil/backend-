import 'dotenv/config';

const integer = (value, fallback) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const flag = (value, fallback) =>
  (value ?? String(fallback)).toString().toLowerCase() === 'true';

export const config = {
  port: integer(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL,
  dbSsl: flag(process.env.DB_SSL, true),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  apiKey: process.env.API_KEY || '',
  maxPageSize: integer(process.env.MAX_PAGE_SIZE, 200),
  seedPassword: process.env.SEED_PASSWORD || 'Dryftq@123'
};

if (!config.databaseUrl) {
  throw new Error(
    'DATABASE_URL is missing. Copy .env.example to .env and set your PostgreSQL connection string.'
  );
}
