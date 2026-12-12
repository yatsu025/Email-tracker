let config;
try {
  ({ config } = await import("./config.js"));
} catch (err) {
  if (err.name === "ConfigError") {
    console.error(`\nConfiguration problem: ${err.message}\n`);
    process.exit(1);
  }
  throw err;
}

const { createApp } = await import("./app.js");
const { migrate } = await import("./db/migrate.js");
const { pool } = await import("./db/pool.js");
const { startPoller } = await import("./services/imap.js");
const { log } = await import("./lib/logger.js");

try {
  await migrate();
} catch (err) {
  console.error(`\nCould not connect to the database: ${err.message}\nCheck DATABASE_URL and DATABASE_SSL in server/.env.\n`);
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  log.info(`Email Tracker running on http://localhost:${config.port}`);
  log.info(`Public tracking address: ${config.publicUrl}`);
});
const stopPoller = startPoller();

async function shutdown(signal) {
  log.info(`${signal} received, shutting down`);
  stopPoller();
  server.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
