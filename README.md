# RCPDL Property Website

RCPDL is a real estate website and internal CRM for RC Property Development Ltd. It has a React website, an Express API, a PostgreSQL database, and an optional private Python service for English/Bengali translation.

## What the project does

- Shows development projects, plots, photos, and availability.
- Lets customers register, sign in, and send inquiries.
- Provides manager tools for projects, plots, inquiries, homepage content, agents, and project assignments.
- Provides an agent workspace for assigned clients, notes, activities, and follow-ups.
- Can translate rendered English website content into Bengali using local models. Translation is optional; the English site works without it.

## Requirements

- Node.js and npm
- PostgreSQL
- Python 3.13 and pip if you want to run translation

Use a terminal from the repository root for the commands below. Keep the API, client, and optional translation service running in separate terminals during development.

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

Translation is an optional, self-hosted service. The browser asks the Express API for translations; the API privately calls FastAPI. The model service is not called directly by the browser.

### Local setup

1. Copy the translation service environment template:

   ```bash
   cp translation-service/.env.example translation-service/.env
   ```

2. Choose a long random token. Put the **same exact value** in `translation-service/.env` and `server/.env` as `TRANSLATION_INTERNAL_TOKEN`.

3. In `server/.env`, set the private service URL:

   ```text
   TRANSLATION_SERVICE_URL=http://127.0.0.1:8000
   ```

4. In another terminal, create the Python environment and install its dependencies:

   ```bash
   cd translation-service
   python3.13 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

5. Start FastAPI from the `translation-service` directory:

   ```bash
   uvicorn app:app --env-file .env --host 127.0.0.1 --port 8000
   ```

6. Start or restart the Express API after setting its translation variables. Use the website language switch to request Bengali.

The first model use downloads the model files from Hugging Face and can take time; later requests reuse the loaded model. The service supports English-to-Bengali and Bengali-to-English. It uses local open-source models and does not require a translation API key or cloud translation account. The browser has its own translation cache; the optional `translations.sql` migration enables a persistent API-side cache.

Keep the Python service private. Do not put `TRANSLATION_INTERNAL_TOKEN` or `TRANSLATION_SERVICE_URL` in a `VITE_*` variable. For hosted deployments, configure the translation service and API on a private network, and use a suitable amount of memory for model inference.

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
  -> private FastAPI /translate (token check and model inference)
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
| `translation-service/app.py` | Private FastAPI app and local translation model inference. |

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
