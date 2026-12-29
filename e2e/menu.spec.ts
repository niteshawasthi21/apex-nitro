import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('navigates the home screen, buys and selects a car, checks maps/levels, and persists settings', async ({
  page,
}, info) => {
  const errors = await open(page);
  await page.screenshot({ path: info.outputPath('menu.png') });

  // Verify Home Screen buttons
  await expect(page.getByTestId('play')).toBeVisible();
  await expect(page.getByTestId('open-car-select')).toBeVisible();
  await expect(page.getByTestId('open-maps')).toBeVisible();
  await expect(page.getByTestId('open-progress')).toBeVisible();
  await expect(page.getByTestId('open-garage')).toBeVisible();
  await expect(page.getByTestId('open-settings')).toBeVisible();

  // Car Selection: preview locked Marlin RT, buy it (separate from selecting), then select it
  await page.getByTestId('open-car-select').click();
  await page.getByTestId('car-marlin').click();
  await expect(page.getByTestId('buy-car')).toBeEnabled();
  await page.getByTestId('buy-car').click();
  await expect(page.getByTestId('credits')).toContainText('500');
  await page.getByTestId('select-car').click();
  await expect(page.getByTestId('select-car')).toBeDisabled();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('menu')).toBeVisible();
  await expect(page.getByText('Marlin RT')).toBeVisible();

  // Garage: verify insufficient credits disables expensive equipment, switch to Visuals & buy matte-black rims + paint
  await page.getByTestId('open-garage').click();
  await expect(page.getByTestId('buy-equip-engine-street')).toBeDisabled();
  await page.getByTestId('tab-visuals').click();
  await page.getByTestId('cosmetic-rims-matte-black').click();
  await expect(page.getByTestId('credits')).toContainText('100');
  await page.getByTestId('paint').nth(1).click();
  await page.screenshot({ path: info.outputPath('garage.png') });
  await page.getByTestId('back').click();

  // Map Selection & Sequential Level Progression
  await page.getByTestId('open-maps').click();
  await expect(page.getByTestId('map-city')).toBeEnabled();
  await expect(page.getByTestId('map-noida')).toBeEnabled();
  await expect(page.getByTestId('map-desert')).toBeDisabled();
  await expect(page.getByTestId('map-jungle')).toBeDisabled();
  await page.screenshot({ path: info.outputPath('maps.png') });
  await page.getByTestId('map-city').click();
  await expect(page.getByTestId('level-city-1')).toBeEnabled();
  await expect(page.getByTestId('level-city-2')).toBeDisabled();
  await page.getByTestId('back').click();
  await page.getByTestId('back').click();

  // Player Progress
  await page.getByTestId('open-progress').click();
  await expect(page.getByTestId('progress-screen')).toBeVisible();
  await page.getByTestId('back').click();

  // Settings persistence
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

test('migrates legacy saves and unlocks next map when Level 5 is completed', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'apex-nitro-save-v1',
      JSON.stringify({
        credits: 3000,
        carId: 'kestrel',
        medals: { e1: 1, e5: 2 },
        bestTimes: { e1: 45.2 },
      }),
    );
  });
  const errors = await open(page);
  await page.getByTestId('open-garage').click();
  await page.getByTestId('buy-equip-engine-street').click();
  await page.getByTestId('equip-engine-street').click();
  await expect(page.getByTestId('unequip-engine-street')).toBeVisible();
  await page.getByTestId('back').click();

  await page.getByTestId('open-maps').click();
  await expect(page.getByTestId('map-city')).toBeEnabled();
  await expect(page.getByTestId('map-desert')).toBeEnabled();
  await expect(page.getByTestId('map-mountain')).toBeDisabled();
  expect(errors).toEqual([]);
});
