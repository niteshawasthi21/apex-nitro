import { expect, Page } from '@playwright/test';

/** Loads the game and collects runtime errors so each test can assert there were none. */
export async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.getByTestId('menu')).toBeVisible({ timeout: 40_000 });
  return errors;
}

export const state = (page: Page) => page.evaluate(() => (window as unknown as { __apex(): State }).__apex());

export interface State {
  dist: number;
  d: number;
  speed: number;
  nitro: number;
  nitroMode: 'off' | 'boost' | 'shockwave';
  time: number;
}

/** Starts the first event and waits until the lights are green. */
export async function startRace(page: Page): Promise<void> {
  await page.getByTestId('play').click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expect.poll(async () => (await state(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.2);
}
