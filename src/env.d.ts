/// <reference types="vite/client" />

interface ImportMetaEnv {
  /* where the client posts analytics; defaults to /api/log on the same origin */
  readonly VITE_ANALYTICS_URL?: string;
}

/* git commit the bundle was built from, injected by vite.config.ts */
declare const __BUILD__: string;
