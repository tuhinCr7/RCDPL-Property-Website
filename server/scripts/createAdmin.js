import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';

const [username, email, password, role = 'content_admin'] = process.argv.slice(2);
if (!username || !email || !password) {
  console.log('Usage: node scripts/createAdmin.js <username> <email> <password> [role]');
  process.exit(1);
}
const hash = await bcrypt.hash(password, 10);
await pool.query(
  'INSERT INTO users (username,email,password_hash,role) VALUES ($1,$2,$3,$4)',
  [username, email.toLowerCase(), hash, role]
);
console.log(`Created ${role}: ${email}`);
await pool.end();