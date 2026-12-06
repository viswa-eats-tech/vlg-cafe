# VLG Cafe

VLG Cafe is a cafe ordering app with a customer-facing Expo frontend and a
FastAPI backend backed by MongoDB. Customers can browse the menu, customize
items, place orders, and check their orders. Admins can manage menu items,
availability, and incoming orders.

## Project structure

- `frontend/` — Expo, Expo Router, React Native, and TypeScript app
- `backend/` — FastAPI API, MongoDB access, admin authentication, and image uploads

## Run locally

You will need Node.js, Yarn, Python 3.12, and a running MongoDB instance (local
or MongoDB Atlas).

1. Configure the backend:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

   Set `MONGO_URL` and `DB_NAME`. To use admin features, set a private
   `ADMIN_PASSWORD` and an `ADMIN_TOKEN_SECRET` of at least 32 characters.

2. In a terminal, install and start the backend:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   python -m uvicorn server:app --reload --host 0.0.0.0 --port 8001
   ```

3. In a second terminal, configure and start the frontend:

   ```powershell
   Copy-Item frontend\.env.example frontend\.env
   cd frontend
   yarn install
   yarn web
   ```

   Open the local URL printed by Expo. For testing on a phone, set
   `EXPO_PUBLIC_BACKEND_URL` to your computer's LAN address instead of
   `127.0.0.1`, then restart Expo.

## Image storage

For production menu photos, configure `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the backend environment.
Without a cloud storage provider, uploads use local disk and may not survive
redeploys.

## Deployment

- Deploy `backend/` as a Python web service and configure `MONGO_URL`,
  `DB_NAME`, `ADMIN_PASSWORD`, and `ADMIN_TOKEN_SECRET` in the hosting
  provider's private environment settings. Use a persistent image provider
  such as Cloudinary for menu photos.
- Deploy `frontend/` as a web app. Build with
  `yarn expo export --platform web` and publish the generated `dist/` folder.
  Set `EXPO_PUBLIC_BACKEND_URL` to the backend's public origin (without an
  `/api` suffix) before building.

## Scheduled backend check

The GitHub Actions workflow checks `/api/menu` daily at 09:00 India time and
can also be run manually. Add a repository variable named `BACKEND_URL` with
the backend's HTTPS origin (without `/api`). This check can wake a sleeping
free service once a day, but it does not prevent the service from spinning
down between checks.

Never commit `.env` files or put backend credentials in frontend environment
variables. The repository includes `.env.example` files with local defaults
and empty secret fields.
