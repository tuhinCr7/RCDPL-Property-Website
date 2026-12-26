import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { pool } from '../db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const arg = process.argv[2] || 'migrations/agent-management.sql';
const sqlPath = path.isAbsolute(arg) ? arg : path.resolve(__dirname, '..', arg);

if (!fs.existsSync(sqlPath)) {
  console.error(`Migration file not found: ${sqlPath}`);
  process.exit(1);
}

const sql = fs.readFileSync(sqlPath, 'utf8');
const client = await pool.connect();

try {
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  console.log(`Migration applied successfully: ${path.basename(sqlPath)}`);
} catch (error) {
  await client.query('ROLLBACK');
  console.error(`Migration rolled back (${path.basename(sqlPath)}):`, error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
