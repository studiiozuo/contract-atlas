import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

export const ENVIRONMENTS = [
  ['studio', '/animation-studio/'], ['lab', '/engineering-lab/'], ['agency', '/pixelspun-agency/'],
  ['gallery', '/ip-gallery/'], ['ventures', '/venture-district/'], ['capabilities', '/capability-matrix/'],
  ['command', '/command-center/'], ['timeline', '/founder-timeline/'], ['nextbuild', '/next-build/'], ['resume', '/resume/'],
] as const;

/** Collect uncaught errors and console errors for a page. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  return errors;
}

/** Run wp-cli against the local dev install, or return null when not available. */
export function wp(args: string): string | null {
  const wpDir = process.env.WP_DIR ?? fileURLToPath(new URL('../../.wp', import.meta.url));
  const phar = `${wpDir}/wp-cli.phar`;
  if (process.env.ZUO_BASE_URL || !existsSync(phar)) return null;
  return execSync(`php ${phar} --allow-root --path=${wpDir}/wordpress ${args}`, { encoding: 'utf8' });
}
