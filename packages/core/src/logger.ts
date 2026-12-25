import pino from "pino";

/** Structured JSON logger (safe for Vercel serverless — no worker-thread transports). */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  base: { service: "medical" },
  redact: {
    paths: ["password", "token", "secret", "otp", "authorization", "cookie", "*.password", "*.token", "*.secret", "*.otp"],
    censor: "[redacted]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
