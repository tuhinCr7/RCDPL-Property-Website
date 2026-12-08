# RCPDL - RC Property Development Ltd.

Real estate plot website (PostgreSQL, Express, React, Node).

## Setup
1. Install Node.js and PostgreSQL. See requirements.txt.
2. Create the database `rcpdl`, then load `server/schema.sql`.
3. Copy `server/.env.example` to `server/.env` and fill in the values.
4. Server: `cd server && npm install && npm run dev` (http://localhost:5001)
5. Client: `cd client && npm install && npm run dev` (http://localhost:5173)
6. Optional demo data: `node scripts/seed.js` (run inside `server`)
7. Create an admin: `node scripts/createAdmin.js <username> <email> <password> content_admin`

## Features so far
- Register, login, roles (customer, sales, content_admin, sys_admin)
- Projects and plots: add, edit, delete, quick status change
- Plot search and filters
- Inquiry form and admin leads page