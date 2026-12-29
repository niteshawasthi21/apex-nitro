import { expect, Page, test } from '@playwright/test';
import { open, startRace, state } from './helpers';

async function expectOnScreen(page: Page, ids: string[]): Promise<void> {
  const view = page.viewportSize()!;
  for (const id of ids) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.y, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(view.width + 1);
    expect(box.y + box.height, id).toBeLessThanOrEqual(view.height + 1);
  }
}

test('fits a phone and drives with touch controls', async ({ page }, info) => {
  const errors = await open(page);
  await expectOnScreen(page, ['play', 'open-car-select', 'open-maps', 'open-garage', 'open-settings']);
  await page.screenshot({ path: info.outputPath('menu.png') });

  await page.getByTestId('open-garage').tap();
  await expectOnScreen(page, ['back', 'car-kestrel']);
  await page.screenshot({ path: info.outputPath('garage.png') });
  await page.getByTestId('back').tap();

  await startRace(page);
  await expectOnScreen(page, ['touch-left', 'touch-right', 'touch-brake', 'touch-nitro', 'pause', 'speed', 'position']);
  await page.getByTestId('touch-nitro').tap();
  await expect.poll(async () => (await state(page)).nitroMode).not.toBe('off');
  await page.screenshot({ path: info.outputPath('race-portrait.png') });

  await page.setViewportSize({ width: 915, height: 412 });
  await expectOnScreen(page, ['touch-left', 'touch-right', 'touch-brake', 'touch-nitro', 'pause', 'speed']);
  await page.screenshot({ path: info.outputPath('race-landscape.png') });
  expect(errors).toEqual([]);
});
