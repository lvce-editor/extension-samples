import { expect, test } from '@playwright/test'

test('hello world notifications stay within their applications and dismiss independently', async ({ page }) => {
  await page.goto('/extension-samples/hello-world/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide')
  const notificationMessage = preview.locator('.NotificationMessage')
  await expect(notificationMessage).toHaveText('Hello World!')
  const notificationMessage2 = page.locator('#source-ide .NotificationMessage')
  await expect(notificationMessage2).toHaveCount(0)
  const runtimeResponse = await page.request.get('/extension-samples/runtime.json')
  const runtime = await runtimeResponse.json()
  await page.evaluate(async (entry) => {
    const renderer = await import(entry)
    await renderer.executeCommand('Application.execute', 'source', 'Notification.create', 'info', 'Source notification')
  }, runtime.entry)
  const source = page.locator('#source-ide')
  const notificationMessage3 = source.locator('.NotificationMessage')
  await expect(notificationMessage3).toHaveText('Source notification')
  for (const application of [source, preview]) {
    await expect
      .poll(() =>
        application.evaluate((element) => {
          const parent = element.getBoundingClientRect()
          const popup = element.querySelector('.Notification')!.getBoundingClientRect()
          return popup.left >= parent.left && popup.right <= parent.right && popup.top >= parent.top && popup.bottom <= parent.bottom
        }),
      )
      .toBe(true)
  }
  await preview.locator('.NotificationCloseButton').click()
  const notificationMessage4 = preview.locator('.NotificationMessage')
  await expect(notificationMessage4).toHaveCount(0)
  const notificationMessage5 = source.locator('.NotificationMessage')
  await expect(notificationMessage5).toHaveText('Source notification')
  await preview.locator('.EditorRow').nth(0).click()
  await page.keyboard.press('F1')
  const palette = preview.locator('.QuickPick')
  await expect(palette).toBeVisible()
  const quickPick = source.locator('.QuickPick')
  await expect(quickPick).toBeHidden()
  await palette.locator('input').fill('>Sample: Hello World')
  await palette.getByRole('option', { exact: true, name: 'Sample: Hello World' }).click()
  await expect(palette).toBeHidden()
  const notificationMessage6 = preview.locator('.NotificationMessage')
  await expect(notificationMessage6).toHaveText('Hello World!')
  await source.locator('.NotificationCloseButton').click()
  const notificationMessage7 = source.locator('.NotificationMessage')
  await expect(notificationMessage7).toHaveCount(0)
  const notificationMessage8 = preview.locator('.NotificationMessage')
  await expect(notificationMessage8).toHaveText('Hello World!')
})
