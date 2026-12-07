# SV Intelligence

Standalone dashboard for Solution Velocity platform administrators. It uses the existing Solution Velocity authentication and approved aggregate datasets.

## Deploy to Vercel

1. In Vercel, choose **Add New → Project** and import this GitHub repository.
2. Use **Vite**, repository root `.`, and **Node.js 22.x**. The build command is `npm run build` and the output directory is `dist`. These settings are already declared in the repository.
3. Deploy the `main` branch. The dashboard works at `/` and `/intelligence`.
4. Sign in with an existing Solution Velocity **platform administrator** account. It creates a separate browser session on the Vercel domain.

The server function defaults to `https://pdlc.dalvigroup.co.in`. No environment variables or database credentials are required for that backend. To use a different authorized Solution Velocity deployment, set the server-only `SV_INTELLIGENCE_BACKEND` to its HTTPS origin.

The app uses the backend’s dataset approvals, disclosure controls, and export settings. It sends no commercial telemetry. Administration, dataset staging, approval, and licensing stay in the backend. The standalone gateway exposes sign-in, sign-out, session check, dashboard reads, and approved CSV export when enabled by the backend.

## Local checks

```sh
npm ci
npm test
npm run build
npm run dev
```

The development server includes a local version of the Vercel gateway. Use a disposable backend for tests involving sign-in or synthetic datasets.
