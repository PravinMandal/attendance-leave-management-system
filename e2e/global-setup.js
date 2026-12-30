import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default async function globalSetup() {
  const backendDir = path.resolve(__dirname, '../backend');
  console.log('Reseeding the database with deterministic demo data...');
  execSync('npm run seed', { cwd: backendDir, stdio: 'inherit', env: process.env });
}
