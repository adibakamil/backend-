import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { forbidden, unauthorized } from '../errors.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      employeeId: user.employee_id || null,
      role: user.active_role_code || 'OPERATOR'
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function readBearer(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

export function requireAuth(req, _res, next) {
  const token = readBearer(req);
  if (!token) return next(unauthorized('Bearer token is required'));
  try {
    req.auth = jwt.verify(token, config.jwtSecret);
    return next();
  } catch {
    return next(unauthorized('Token is invalid or expired'));
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (roles.length && !roles.includes(req.auth.role)) {
      return next(forbidden(`This endpoint requires one of: ${roles.join(', ')}`));
    }
    return next();
  };
}

/** Protects the generic table API only when API_KEY is configured. */
export function requireApiKey(req, _res, next) {
  if (!config.apiKey) return next();
  const provided = req.headers['x-api-key'];
  if (provided !== config.apiKey) return next(unauthorized('Valid X-API-Key header is required'));
  return next();
}
