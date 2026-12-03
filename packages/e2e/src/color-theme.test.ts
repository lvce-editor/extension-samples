import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

const helloWorldOption = /Hello World/

const getColorTheme = async (page: Page): Promise<string | undefined> =>
  page.evaluate(() => JSON.parse(globalThis.localStorage.getItem('preferences') || '{}')['workbench.colorTheme'])

test('playground uses the slime theme despite another saved theme preference', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('preferences', JSON.stringify({ 'workbench.colorTheme': 'ayu' }))
    localStorage.setItem(
      'extension-samples:workspace:file-system-provider',
      JSON.stringify({ '/src/main.ts': "export const message = 'Saved draft'\n" }),
    )
  })

  await page.goto('/extension-samples/file-system-provider/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await expect.poll(() => getColorTheme(page)).toBe('slime')
  const editor = page.locator('#source-ide .Editor')
  await expect(editor).toContainText('Saved draft')
  const previewIde = page.locator('#preview-ide')
  await expect(previewIde).toBeVisible()

  await page.reload()
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-playground-ready', 'true')
  await expect.poll(() => getColorTheme(page)).toBe('slime')
  const editor2 = page.locator('#source-ide .Editor')
  await expect(editor2).toContainText('Saved draft')

  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('combobox', { name: 'Choose an extension sample' }).fill('Hello World')
  await page.getByRole('option', { name: helloWorldOption }).click()
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-playground-ready', 'true')
  await expect.poll(() => getColorTheme(page)).toBe('slime')
  const editor3 = page.locator('#source-ide .Editor')
  await expect(editor3).toBeVisible()
  const previewIde2 = page.locator('#preview-ide')
  await expect(previewIde2).toBeVisible()
})
