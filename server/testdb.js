import 'dotenv/config';
import { pool } from './db.js';

try {
  const r = await pool.query('SELECT NOW() AS time, current_user AS usr');
  console.log('✅ Database connected:', r.rows[0]);
  const t = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
  console.log('Tables:', t.rows.map((x) => x.table_name));
} catch (e) {
  console.error('❌ Connection failed:', e.message);
}
await pool.end();