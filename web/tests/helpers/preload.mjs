import { AsyncLocalStorage } from "node:async_hooks";

globalThis.AsyncLocalStorage = AsyncLocalStorage;
process.env.JWT_SECRET = "ci-test-verification-placeholder-2026";
process.env.MONGODB_DB_NAME =
  process.env.MONGODB_TEST_DB_NAME || "dungviec_ai_recruitment_test";
process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
