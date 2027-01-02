# RCPDL Property Website

RCPDL is a real estate website and internal CRM for RC Property Development Ltd. It has a React website, an Express API, a PostgreSQL database, and optional server-side Groq translation.

## What the project does

- Shows development projects, plots, photos, and availability.
- Lets customers register, sign in, and send inquiries.
- Provides manager tools for projects, plots, inquiries, homepage content, agents, and project assignments.
- Provides an agent workspace for assigned clients, notes, activities, and follow-ups.
- Can translate rendered English website content into Bengali through Groq. Translation is optional; the English site works without it.
- Includes a public English/Bengali property assistant that searches published property records and submits callback requests through the existing inquiry and agent workflow.

## Requirements

- Node.js and npm
- PostgreSQL

Use a terminal from the repository root for the commands below. Keep the API and client running in separate terminals during development.

## 1. Create the database

Start PostgreSQL, then create a database named `rcpdl` and load the base schema:

```bash
createdb rcpdl
psql -d rcpdl -f server/schema.sql
```

If your PostgreSQL installation requires a username, add it to the commands, for example `createdb -U postgres rcpdl` and `psql -U postgres -d rcpdl -f server/schema.sql`.

The schema defines users, projects, plots, image galleries, inquiries, agent assignments, CRM activity/history, and homepage settings. For an existing database, apply the migration files needed to bring that database up to date. The migration runner accepts one file path at a time; run it from the `server` directory:

```bash
cd server
node scripts/runMigration.js migrations/translations.sql
```

The translation migration adds a persistent cache table. Translation can still run without the cache table, but saved translations will not persist across API restarts.

The property assistant stores conversations in PostgreSQL. Apply its migration to an existing database before deploying the API:

```bash
node scripts/runMigration.js migrations/chatbot.sql
```

## 2. Configure the API

Copy the API environment template and edit the values:

```bash
cp server/.env.example server/.env
```

Set `DATABASE_URL` to the PostgreSQL connection string for the database you created. For a typical local setup it looks like:

```text
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/rcpdl
```

Set `JWT_SECRET` to a long, private random value. For example, generate one with:

```bash
openssl rand -hex 32
```

The API listens on port `5001` by default. You can set `PORT` to change it. `UPLOAD_DIR` is optional locally; without it, uploaded files go to `server/uploads`.

## 3. Install and start the API

```bash
cd server
npm install
npm run dev
```

The API should report that it is running at `http://localhost:5001`. In development, the client’s Vite server proxies `/api` and `/uploads` to this port.

## 4. Install and start the website

Open another terminal at the repository root:

```bash
cd client
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

The frontend API base defaults to `/api`, so the development proxy works without additional configuration. If the frontend and API use different domains, create `client/.env` and set `VITE_API_URL` to the API URL **including `/api`**, for example:

```text
VITE_API_URL=https://api.example.com/api
```

Restart Vite after changing frontend environment variables.

## 5. Create an administrator and optional demo data

Run these from the `server` directory after the database and API environment are configured:

```bash
node scripts/createAdmin.js <username> <email> <password> content_admin
```

The role may be `content_admin`, `sys_admin`, or `super_admin`. The script creates a manager account; use the email and password to sign in.

To add sample projects and plots, run:

```bash
node scripts/seed.js
```

## Translation setup

The browser asks the Express API for translations. The API calls Groq’s OpenAI-compatible chat completions endpoint; the browser never receives the Groq key. Set `GROQ_API_KEY` in `server/.env` and restart the API. `GROQ_TRANSLATION_MODEL` defaults to `openai/gpt-oss-20b`. The English site continues to work if the key is absent. The browser and optional PostgreSQL cache reduce repeated requests.

The property assistant uses the same backend `GROQ_API_KEY` and `GROQ_TRANSLATION_MODEL`; it has no separate API credential. If Groq is unavailable, the assistant can still return database-backed property cards and a fallback response. Chat callback requests become regular unassigned leads for managers to route through the existing assignment tools. Assigned agents can read the linked assistant transcript in the client profile.

## How requests move through the app

A typical website request follows this path:

```text
React page or component
        -> client/src/api.js (Axios, API base URL, bearer token)
        -> server/index.js (Express middleware and route mount)
        -> server/routes/*.js (validation, permissions, business logic)
        -> server/db.js and PostgreSQL
        -> JSON response back to the React page
```

For example, the inquiry form posts to `/api/leads`. `server/routes/leads.js` composes the lead routers: `server/routes/leads/public.js` handles public submissions, `staff.js` handles staff queries and updates, and `admin.js` handles manager assignment and deletion. Authentication is checked by the server, even when the frontend also hides pages from unauthorized roles.

The translation path is:

```text
WebsiteTranslator.jsx
  -> POST /api/translation/translate (Express validates and checks cache)
  -> Groq chat completions (server-only API key)
  -> translated text returned to the browser
```

## Main folders and files

| Path | Responsibility |
| --- | --- |
| `client/src/pages/` | Public website, admin screens, agent workspace, and account pages. |
| `client/src/components/` | Shared UI such as forms, layouts, navigation, galleries, and website translation. |
| `client/src/context/` | Shared authentication, language, and homepage settings state. |
| `client/src/api.js` | Axios setup, API URL, auth token header, and uploaded asset URLs. |
| `server/index.js` | Express startup, middleware, upload serving, and API route mounting. |
| `server/routes/` | API endpoints grouped by projects, plots, auth, leads, agents, settings, and translation. |
| `server/middleware/` | JWT authentication, role checks, and async error forwarding. |
| `server/schema.sql` | Base PostgreSQL tables and relationships. |
| `server/migrations/` | SQL changes for databases that need later features or schema updates. |
| `server/scripts/` | Admin account creation, demo data, and migration runner. |
| `translation-service/app.py` | Legacy local translation service; not used by the current website. |

## Uploaded images

Images are stored as files, while PostgreSQL stores their `/uploads/...` paths. The client resizes/compresses uploads before sending them, and the API enforces a 5 MB file limit. Locally, files are stored in `server/uploads` unless `UPLOAD_DIR` is configured.

For deployment, attach persistent storage to the API service and set `UPLOAD_DIR` to its mounted directory. Many hosting platforms erase files on local disks during redeploys. If the frontend and API use separate domains, set `VITE_API_URL` to the API origin ending in `/api`; image paths are then resolved against the API host.

## Useful commands

From `client/`:

```bash
npm run dev      # start the Vite development server
npm run build    # create a production frontend build
npm run lint     # lint frontend source
```

From `server/`:

```bash
npm run dev      # start the API with Node watch mode
npm start        # start the API normally
npm run seed     # load demo projects and plots
```
