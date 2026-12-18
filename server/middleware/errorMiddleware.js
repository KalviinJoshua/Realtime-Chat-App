const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.originalUrl}`
  });
};

const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err.name === "ValidationError") {
    statusCode = 400;
    const messages = Object.values(err.errors).map((item) => item.message);
    message = messages[0] || "Validation failed";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "An account with this email already exists";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier";
  } else if (
    err.name === "JsonWebTokenError" ||
    err.name === "TokenExpiredError"
  ) {
    statusCode = 401;
    message = "Not authorized. Invalid or expired token.";
  }

  const isProduction = process.env.NODE_ENV === "production";
  const safeMessage =
    isProduction && statusCode >= 500 ? "Internal server error" : message;

  res.status(statusCode).json({
    success: false,
    message: safeMessage
  });
};

module.exports = { notFound, errorHandler };
