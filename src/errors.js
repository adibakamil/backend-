export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new ApiError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Authentication required') =>
  new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have access to this resource') =>
  new ApiError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Resource not found') => new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message, details) => new ApiError(409, 'CONFLICT', message, details);

export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

export function success(res, data, meta, status = 200) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {})
      }
    });
  }

  // PostgreSQL errors surfaced through `pg`.
  if (error?.code === '23505') {
    return res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE_VALUE', message: 'A record with the same unique value already exists' }
    });
  }
  if (error?.code === '23503') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_REFERENCE', message: 'A referenced record does not exist' }
    });
  }
  if (error?.code === '23502') {
    return res.status(400).json({
      success: false,
      error: { code: 'MISSING_REQUIRED_FIELD', message: error.message }
    });
  }
  if (error?.code === '22P02' || error?.code === '42703' || error?.code === '42601') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_QUERY', message: 'Invalid value, column or query syntax' }
    });
  }

  console.error('[error]', error);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' }
  });
}
