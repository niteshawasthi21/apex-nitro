import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('navigates the menus and keeps garage and settings choices', async ({ page }, info) => {
  const errors = await open(page);
  await page.screenshot({ path: info.outputPath('menu.png') });

  await page.getByTestId('open-garage').click();
  await page.getByTestId('car-marlin').click();
  await page.getByTestId('paint').nth(1).click();
  await page.getByTestId('upgrade-speed').click();
  await expect(page.getByTestId('credits')).toContainText('1200');
  await page.screenshot({ path: info.outputPath('garage.png') });
  await page.getByTestId('back').click();

  await page.getByTestId('open-tracks').click();
  await expect(page.getByTestId('event-e1')).toBeEnabled();
  await expect(page.getByTestId('event-e2')).toBeDisabled();
  await page.screenshot({ path: info.outputPath('tracks.png') });
  await page.getByTestId('back').click();

  await page.getByTestId('open-settings').click();
  await page.getByTestId('vol-master').fill('0.25');
  await page.getByTestId('controls').selectOption('touchdrive');

  await page.reload();
  await expect(page.getByTestId('menu')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Marlin RT')).toBeVisible();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('vol-master')).toHaveValue('0.25');
  await expect(page.getByTestId('controls')).toHaveValue('touchdrive');
  expect(errors).toEqual([]);
});
