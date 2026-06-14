class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: "Not Found" });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status && Number.isInteger(err.status) ? err.status : 500;

  req.log.error(
    {
      status,
      err: { name: err.name, message: err.message, stack: err.stack, details: err.details },
    },
    "Request failed"
  );

  const payload = {
    error: err.message || "Internal Server Error",
  };
  if (err.details) payload.details = err.details;

  res.status(status).json(payload);
}

module.exports = { HttpError, notFoundHandler, errorHandler };

