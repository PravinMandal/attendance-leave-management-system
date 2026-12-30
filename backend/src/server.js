import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Attendly API running on http://localhost:${env.port}`);
});

pool
  .query('SELECT 1')
  .then(() => {
    console.log(`Database connected: ${env.db.name} @ ${env.db.host}:${env.db.port}`);
  })
  .catch((error) => {
    console.error(`Database connection failed: ${error.message}`);
    console.error('Check that MySQL is running and backend/.env is configured. Run "npm run seed" to create tables and demo data.');
  });

function shutdown(signal) {
  console.log(`\n${signal} received, shutting down...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
