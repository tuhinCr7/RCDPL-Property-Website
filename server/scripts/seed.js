import 'dotenv/config';
import { pool } from '../db.js';

const projects = [
  ['Green Valley', 'green-valley', 'Savar, Dhaka', 12.5, 'ongoing', true],
  ['Lake View City', 'lake-view-city', 'Gazipur', 30, 'upcoming', true],
  ['Sunrise Garden', 'sunrise-garden', 'Narayanganj', 8, 'completed', false],
  ['RC Maya Kanon', 'rc-maya-kanon', 'Abdullahpur, Keranigonj, Dhaka', null, 'ongoing', true, 'RC Property', 'RC Maya Kanon is a planned residential land development project by RC Property Development Limited, designed to combine modern living with natural surroundings in a peaceful and sustainable community.\n\nRC Maya Kanon is a residential land development initiative of RC Property Development Limited, a concern of Real Capita Group. The project is envisioned to create a well-planned residential community where modern living meets the beauty of nature.\n\nWith an emphasis on environmental sustainability, organized infrastructure, green surroundings, and comfortable living, RC Maya Kanon aims to provide a peaceful residential environment for individuals and families.\n\nThe project reflects Real Capita Group’s commitment to responsible land development, customer satisfaction, and sustainable urban growth. RC Maya Kanon offers an opportunity for prospective homeowners to build their dream homes in a thoughtfully planned community while exploring long-term property ownership opportunities.\n\nThrough its vision of combining nature, modern living, and sustainable development, RC Maya Kanon aspires to become a desirable residential destination for future generations.', '/project-images/rc-maya-kanon.jpg'],
  ['RC Rivery Village', 'rc-rivery-village', 'Rupgonj, Narayangonj', null, 'ongoing', true, 'RC Property', 'A location-focused project near the Rupgonj area with practical development potential.\n\nRC Rivery Village is designed as a location-oriented project under the RC Property portfolio. The project highlights organized planning, environmental appeal, and long-term land value. It supports the group’s broader aim of creating reliable and practical real estate opportunities.', '/project-images/rc-rivery-village.jpg'],
  ['RC South Valley', 'rc-south-valley', 'Abdullahpur, Keranigonj, Dhaka', null, 'ongoing', true, 'RC Property', 'A planned development project created around accessibility, layout quality, and future growth.\n\nRC South Valley is one of the featured projects under RC Property. The project focuses on location strength, organized land use, and dependable development planning. It is presented as part of Real Capita Group’s continuous effort to build structured and value-driven projects.', '/project-images/rc-south-valley.jpg'],
  ['RC Bondhujon Abashon', 'rc-bondhujon-abashon', 'Abdullahpur, Keranigonj, Dhaka', null, 'ongoing', true, 'RC Property', 'A residential-focused project built around community, planning, and sustainable growth.\n\nRC Bondhujon Abashon is a residential project under the RC Property concern. The project emphasizes community-focused planning, practical location value, and customer trust. It strengthens the company’s real estate portfolio with a focus on responsible and organized development.', '/project-images/rc-bondhujon-abashon.jpg'],
];
const facings = ['north', 'south', 'east', 'west'];
const statuses = ['available', 'available', 'available', 'booked', 'sold'];

// Source pages do not publish site acreage for the RC Property projects.
// Keep this field empty rather than inventing a value.
await pool.query('ALTER TABLE projects ALTER COLUMN total_area_acres DROP NOT NULL');

for (const [name, slug, location, acres, dev, featured, developer = 'RCPDL', description = '', coverImage = null] of projects) {
  const { rows } = await pool.query(
    `INSERT INTO projects (name, slug, location, total_area_acres, development_status, is_featured, developer_name, description, cover_image)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [name, slug, location, acres, dev, featured, developer, description, coverImage]
  );
  if (slug.startsWith('rc-')) {
    await pool.query(
      `UPDATE projects SET location = $2, total_area_acres = $3, development_status = $4,
       is_featured = $5, developer_name = $6, description = $7, cover_image = $8 WHERE id = $1`,
      [rows[0].id, location, acres, dev, featured, developer, description, coverImage]
    );
    continue;
  }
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
