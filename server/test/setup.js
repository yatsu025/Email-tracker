// Imported first by every test file. Provides a complete, valid configuration for the tests.
Object.assign(process.env, {
  DATABASE_URL: process.env.TEST_DATABASE_URL || "postgresql://unused:unused@127.0.0.1:1/unused",
  DATABASE_SSL: "false",
  ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  PUBLIC_URL: "http://localhost:4010",
  APP_USERNAME: "tester",
  APP_PASSWORD: "test-pass:word",
  PORT: "4010",
  LOG_LEVEL: "silent",
});
