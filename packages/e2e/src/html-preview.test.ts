import { expect, test } from '@playwright/test'
import { runCommand } from './RunCommand.ts'

test('opens a live HTML preview and reports parse errors until the source is corrected', async ({ page }) => {
  await page.goto('/extension-samples/html-preview/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await runCommand(page, 'Sample: Open HTML Preview')
  const preview = page.locator('#preview-ide')
  const sideBar = preview.locator('.SideBar')
  await expect(sideBar).toContainText('HTML Preview')
  const sideBar2 = preview.locator('.SideBar')
  await expect(sideBar2).toContainText('Hello, HTML')

  await preview.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('<main><h1>Updated</h1><p>Live edit</p></main><div')
  const htmlPreviewError = preview.locator('.HtmlPreviewError')
  await expect(htmlPreviewError).toContainText('Invalid or unsupported HTML')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('<main><h1>Updated</h1><p>Live edit</p></main>')
  const htmlPreviewError2 = preview.locator('.HtmlPreviewError')
  await expect(htmlPreviewError2).toHaveCount(0)
  const sideBar3 = preview.locator('.SideBar')
  await expect(sideBar3).toContainText('Updated')
  const sideBar4 = preview.locator('.SideBar')
  await expect(sideBar4).toContainText('Live edit')
})
