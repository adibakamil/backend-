import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { checkConnection } from './db.js';
import { asyncHandler, errorHandler, notFound, success } from './errors.js';
import { alertsRouter, notificationsRouter } from './routes/alerts.js';
import { authRouter } from './routes/auth.js';
import { catalogHandlers, catalogRouter } from './routes/catalog.js';
import { dashboardRouter } from './routes/dashboard.js';
import { dataRouter } from './routes/data.js';
import { metaRouter } from './routes/meta.js';
import { observationsRouter } from './routes/observations.js';
import { qualityRouter } from './routes/quality.js';

export const app = express();

app.disable('x-powered-by');

const allowedOrigins = config.corsOrigin.split(',').map((origin) => origin.trim());
app.use(
  cors({
    origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key']
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const db = await checkConnection();
    return success(res, { status: 'ok', database: db.database, user: db.username });
  })
);

app.get('/api', (_req, res) =>
  success(res, {
    name: 'DRYFTQ Central API',
    version: '1.0.0',
    endpoints: {
      meta: '/api/meta/tables',
      genericData: '/api/data/:table',
      auth: '/api/auth/login',
      catalog: '/api/catalog/*',
      observations: '/api/observations',
      quality: '/api/quality-records',
      dashboard: '/api/dashboard/operator',
      alerts: '/api/drift-alerts'
    }
  })
);

app.use('/api/meta', metaRouter);
app.use('/api/data', dataRouter);
app.use('/api/auth', authRouter);
app.use('/api/catalog', catalogRouter);

// Short aliases used by simple frontends.
const alias = (handler) => {
  const router = express.Router();
  router.get('/', asyncHandler(handler));
  return router;
};
app.use('/api/plants', alias(catalogHandlers.plants));
app.use('/api/areas', alias(catalogHandlers.areas));
app.use('/api/machines', alias(catalogHandlers.machines));
app.use('/api/shifts', alias(catalogHandlers.shifts));
app.use('/api/categories', alias(catalogHandlers.categories));
app.use('/api/severities', alias(catalogHandlers.severities));

app.use('/api/observations', observationsRouter);
app.use('/api/quality-records', qualityRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/drift-alerts', alertsRouter);
app.use('/api/notifications', notificationsRouter);

app.use((req, _res, next) => next(notFound(`Route ${req.method} ${req.path} not found`)));
app.use(errorHandler);
