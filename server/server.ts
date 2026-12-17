/* Entry point. Env: PORT (8787), DB_PATH (data/iso-night.db), ADMIN_TOKEN (optional, guards GET /api). */
import { resolve } from 'node:path';
import { startServer } from './app.ts';

const port = Number(process.env.PORT) || 8787;
const dbPath = process.env.DB_PATH ?? resolve(import.meta.dirname, '../data/iso-night.db');
const adminToken = process.env.ADMIN_TOKEN || undefined;
startServer({ port, dbPath, adminToken });
console.log(`Iso Night on http://localhost:${port}  (db ${dbPath}${adminToken ? ', admin token required' : ''})`);
