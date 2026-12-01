import 'dotenv/config';
import { pool } from '../db.js';

const projects = [
  ['Green Valley', 'green-valley', 'Savar, Dhaka', 12.5, 'ongoing', true],
  ['Lake View City', 'lake-view-city', 'Gazipur', 30, 'upcoming', true],
  ['Sunrise Garden', 'sunrise-garden', 'Narayanganj', 8, 'completed', false],
];
const facings = ['north', 'south', 'east', 'west'];
const statuses = ['available', 'available', 'available', 'booked', 'sold'];

for (const [name, slug, location, acres, dev, featured] of projects) {
  const { rows } = await pool.query(
    `INSERT INTO projects (name, slug, location, total_area_acres, development_status, is_featured)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [name, slug, location, acres, dev, featured]
  );
  for (let i = 1; i <= 8; i++) {
    const size = 1800 + i * 360;
    await pool.query(
      `INSERT INTO plots (project_id, plot_number, block, size_sqft, price, facing, is_corner, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (project_id, plot_number) DO NOTHING`,
      [rows[0].id, String(i), i <= 4 ? 'A' : 'B', size, size * 1500,
       facings[i % 4], i % 4 === 0, statuses[i % 5]]
    );
  }
}
console.log('Demo data added');
await pool.end();
