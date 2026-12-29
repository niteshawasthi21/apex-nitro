import { expect, test } from '@playwright/test';
import { open, startRace, state } from './helpers';

test('starts a race, steers and uses both nitro stages', async ({ page }, info) => {
  const errors = await open(page);
  await startRace(page);
  await expect.poll(async () => (await state(page)).speed).toBeGreaterThan(15);
  await expect(page.getByTestId('speed')).not.toHaveText('0');

  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).nitroMode).toBe('boost');
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('nitro')).toHaveAttribute('data-mode', 'shockwave');
  await page.screenshot({ path: info.outputPath('shockwave.png') });

  const before = (await state(page)).d;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state(page)).d).toBeGreaterThan(before + 1.5);
  await page.keyboard.up('KeyD');
  const right = (await state(page)).d;
  await page.keyboard.down('KeyA');
  await expect.poll(async () => (await state(page)).d).toBeLessThan(right - 1.5);
  await page.keyboard.up('KeyA');
  await page.screenshot({ path: info.outputPath('driving.png') });
  expect(errors).toEqual([]);
});

test('pauses, resumes and quits', async ({ page }) => {
  const errors = await open(page);
  await startRace(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const frozen = (await state(page)).time;
  await page.waitForTimeout(600);
  expect((await state(page)).time).toBe(frozen);
  await page.getByTestId('resume').click();
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(frozen + 0.3);
  await page.getByTestId('pause').click();
  await page.getByTestId('quit').click();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('finishes a whole race and shows the results', async ({ page }, info) => {
  test.setTimeout(240_000);
  // TouchDrive steers itself, so the race completes without any input
  await page.addInitScript(() =>
    localStorage.setItem('apex-nitro-save-v1', JSON.stringify({ settings: { controls: 'touchdrive' } })),
  );
  const errors = await open(page);
  await startRace(page);
  await page.waitForTimeout(12_000);
  await page.screenshot({ path: info.outputPath('midrace.png') });
  await expect(page.getByTestId('results')).toBeVisible({ timeout: 180_000 });
  await page.screenshot({ path: info.outputPath('results.png') });
  await page.getByTestId('retry').click();
  await expect(page.getByTestId('countdown')).toBeVisible();
  expect(errors).toEqual([]);
});
