
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const dns = require("node:dns");
const http = require("node:http");
const { Server } = require("socket.io");

const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const {
  securityHeaders,
  sanitizeInputs,
  createRateLimiter
} = require("./middleware/securityMiddleware");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const messageRoutes = require("./routes/messageRoutes");
const { registerSocketHandlers } = require("./socket/socketHandler");

require("dotenv").config();

// MongoDB DNS configuration
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const app = express();
const httpServer = http.createServer(app);
const isProduction = process.env.NODE_ENV === "production";

app.disable("x-powered-by");
if (isProduction) {
  app.set("trust proxy", 1);
}

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOriginValidator = (origin, callback) => {
  // Allow non-browser clients (curl, server-to-server, mobile) with no Origin header
  if (!origin || allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  return callback(new Error("CORS origin not allowed"));
};

// Security & request parsing middleware
app.use(securityHeaders);
app.use(cors({
  origin: corsOriginValidator,
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "32kb" }));
app.use(sanitizeInputs);

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many authentication attempts. Please try again in 15 minutes."
});

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: "Too many requests. Please slow down.",
  skip: (req) => req.path === "/health"
});

// Socket.io configuration
const io = new Server(httpServer, {
  cors: {
    origin: corsOriginValidator,
    methods: ["GET", "POST"],
    credentials: true
  },
  maxHttpBufferSize: 1e5 // 100 KB max socket payload
});

app.set("io", io);

// API test route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to NexusChat API!",
    status: "Server is running",
    database: mongoose.connection.readyState === 1
      ? "Connected"
      : "Disconnected",
    socket: "Enabled"
  });
});

// Health check route
app.get("/api/health", (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;

  res.status(isDbConnected ? 200 : 503).json({
    status: isDbConnected ? "ok" : "degraded",
    message: "NexusChat API health check",
    database: isDbConnected ? "Connected" : "Disconnected",
    socket: "Enabled",
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use("/api", apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

// Socket connection and real-time messaging handlers
registerSocketHandlers(io);

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from .env");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from .env");
    }

    if (isProduction && process.env.JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters in production");
    }

    if (isProduction && !process.env.CLIENT_URL) {
      throw new Error("CLIENT_URL must be configured in production");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected successfully!");

    httpServer.listen(PORT, () => {
      console.log(`NexusChat server running on http://localhost:${PORT}`);
      console.log("Socket.io server is ready!");
    });

  } catch (error) {
    console.error("Startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
