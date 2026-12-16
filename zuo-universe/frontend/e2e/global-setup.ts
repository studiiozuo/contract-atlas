import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Clear rate-limit transients on the local dev install so re-runs can submit the form. */
export default async function globalSetup() {
  const wpDir = process.env.WP_DIR ?? fileURLToPath(new URL('../../.wp', import.meta.url));
  const phar = `${wpDir}/wp-cli.phar`;
  if (!process.env.ZUO_BASE_URL && existsSync(phar)) {
    execSync(`php ${phar} --allow-root --path=${wpDir}/wordpress transient delete --all`, { stdio: 'ignore' });
  }
}
