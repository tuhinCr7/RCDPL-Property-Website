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

For an existing database, run new migrations once, including
`server/migrations/image-galleries.sql` for project and plot image galleries.

## Deployment uploads

If the frontend and API are deployed on different domains, set `VITE_API_URL` in the frontend deployment to the API URL including `/api` (for example, `https://api.example.com/api`). This also makes stored `/uploads/...` paths load from the API server.

Local server storage is not durable on most hosting platforms. Attach a persistent disk to the API service and set `UPLOAD_DIR` to its mounted path (for example, `/var/data/rcpdl-uploads`) before deploying. Existing images need to be copied to that disk once.

Images are saved as files in `server/uploads` locally (or in `UPLOAD_DIR` when configured); PostgreSQL stores only their `/uploads/...` reference paths. The client automatically compresses large image uploads to below the server's 5 MB limit.

## Free self-hosted translation

The language switch uses local, open-source models only: Paar EN→BN and OPUS
BN→EN (both Apache-2.0). No cloud translation account, API key, or billing is
used. Start the private Python service before the Express server:

```bash
cd translation-service
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app:app --env-file .env --host 127.0.0.1 --port 8000
```

Set `TRANSLATION_SERVICE_URL` and the same `TRANSLATION_INTERNAL_TOKEN` in
`server/.env`. Models download once from Hugging Face and are then reused in
memory. Run `server/migrations/translations.sql` to add the non-destructive
translation cache table. On Render, run this as a private Python service; free
instances may cold-start or lack sufficient memory, so a 1 GB+ instance is the
practical minimum. Never expose its URL/token through `VITE_*` variables.

## Features so far
- Register, login, roles (customer, sales, content_admin, sys_admin)
- Projects and plots: add, edit, delete, quick status change
- Multiple project gallery images with slideshow and plot image uploads
- Plot search and filters
- Inquiry form and admin leads page
