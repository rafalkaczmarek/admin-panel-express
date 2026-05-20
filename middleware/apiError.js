const { AuthError } = require('../services/authService');

function apiNotFound(req, res) {
  res.status(404).json({ code: 'NOT_FOUND', message: 'Resource not found.' });
}

// eslint-disable-next-line no-unused-vars
function apiErrorHandler(err, req, res, next) {
  if (err instanceof AuthError) {
    return res.status(err.status).json({ code: err.code, message: err.message });
  }

  const status = err.status || 500;
  const isServerError = status >= 500;

  if (isServerError) {
    console.error('[api error]', err);
  }

  res.status(status).json({
    code: err.code || (isServerError ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
    message: isServerError ? 'Internal server error.' : err.message,
  });
}

module.exports = {
  apiNotFound,
  apiErrorHandler,
};
