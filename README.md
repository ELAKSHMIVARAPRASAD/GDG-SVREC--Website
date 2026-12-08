<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# GDG SVREC Website

Official GDG on Campus website for SVREC. The project includes a React/Vite frontend and an Express API server.

## Prerequisites

Install Node.js 22.12 or newer and npm. The same setup works on Windows, macOS, and Linux, using any IDE with a terminal.

## Run locally

Clone this repository, open the project folder (the one containing `package.json`) in your IDE, and run these commands in its terminal:

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. If port 3000 is already in use, set `PORT` in `.env` to an available port.

The app starts without a `.env` file. Gemini-powered features require a valid `GEMINI_API_KEY`; replace the example placeholder in `.env.example` if you configure the key. `APP_URL`, `ADMIN_PASSWORD`, and `MEMBER_DEMO_PASSWORD` are optional deployment/account settings. Never commit `.env` or secrets.

The server loads `.env` from the project directory and stores local app data under `data/`. This folder is ignored by Git.

## Production

Build and start the production server:

```sh
npm run build
npm start
```

`npm start` serves the production frontend from `dist`. For a hosted deployment, use a Node.js host that supports a persistent writable filesystem for the app's local data. GitHub Pages alone cannot run the Express API, authentication, or data storage.

## GitHub checks

GitHub Actions runs the TypeScript check and production build on pushes and pull requests.
