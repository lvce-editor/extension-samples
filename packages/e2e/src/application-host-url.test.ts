import { expect, test } from '@playwright/test'
import { resetSample } from './PlaygroundControls.ts'

const htmlPreviewUrl = /\/extension-samples\/html-preview\/$/
const completionPreviewUrl = /\/extension-samples\/completion-provider\/$/
const completionProviderOption = /Completion Provider/
const htmlPreviewOption = /HTML Preview/
const resetSampleOption = /Reset sample/

test('selects a sample with the status bar QuickPick and preserves the current URL on cancellation', async ({ page }) => {
  await page.goto('/extension-samples/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })

  await page.goto('/extension-samples/source-control-provider/')
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const originalUrl = page.url()
  await page.getByRole('button', { name: 'Choose a sample' }).click()
  const quickPick = page.getByRole('option')
  await expect(quickPick.filter({ hasText: completionProviderOption })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(originalUrl)

  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('option', { name: completionProviderOption }).click()
  await expect(page).toHaveURL(completionPreviewUrl)
  const previewStatus = page.locator('#preview-status')
  await expect(previewStatus).toHaveText('Preview ready')
})

test('keeps both native status bars visible without the custom toolbar and pane headers', async ({ page }) => {
  await page.goto('/extension-samples/file-system-provider/')
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })

  const idePane = page.locator('.Toolbar, .IdePane > header')
  await expect(idePane).toHaveCount(0)
  const statusBar = page.locator('#source-ide .StatusBar')
  await expect(statusBar).toBeVisible()
  const statusBar2 = page.locator('#preview-ide .StatusBar')
  await expect(statusBar2).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a sample' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Preview ready' })).toBeVisible()
  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('combobox', { name: 'Choose an extension sample' }).fill('Reset sample')
  await expect(page.getByRole('option', { name: resetSampleOption })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.setViewportSize({ height: 800, width: 1100 })
  const statusBar3 = page.locator('#source-ide .StatusBar')
  await expect(statusBar3).toBeVisible()
  const statusBar4 = page.locator('#preview-ide .StatusBar')
  await expect(statusBar4).toBeVisible()
})

test('removes the legacy applicationHost parameter after startup and preserves the rest of the URL', async ({ page }) => {
  await page.goto('/extension-samples/file-system-provider/?applicationHost=1&campaign=trello#readme')
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const previewStatus2 = page.locator('#preview-status')
  await expect(previewStatus2).toHaveText('Preview ready')

  const url = new URL(page.url())
  expect(url.searchParams.has('applicationHost')).toBe(false)
  expect(url.searchParams.get('campaign')).toBe('trello')
  expect(url.hash).toBe('#readme')

  await page.reload()
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const previewStatus3 = page.locator('#preview-status')
  await expect(previewStatus3).toHaveText('Preview ready')
  const editor = page.locator('#source-ide .Editor')
  await expect(editor).toHaveCount(1)

  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('combobox', { name: 'Choose an extension sample' }).fill('HTML Preview')
  await page.getByRole('option', { name: htmlPreviewOption }).click()
  await expect(page).toHaveURL(htmlPreviewUrl)
  const targetLocator6 = page.locator('body')
  await expect(targetLocator6).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await resetSample(page)
  const targetLocator7 = page.locator('body')
  await expect(targetLocator7).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  expect(new URL(page.url()).searchParams.has('applicationHost')).toBe(false)
})
