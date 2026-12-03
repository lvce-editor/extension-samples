import { expect, test } from '@playwright/test'
import { resetSample } from './PlaygroundControls.ts'

test('source editor opens the manifest beside the configured entry and restores both on reset', async ({ page }) => {
  await page.goto('/extension-samples/hello-world/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })

  const source = page.locator('#source-ide')
  const manifestTab = source.getByRole('tab', { name: 'extension.json Close' })
  const sourceTab = source.getByRole('tab', { name: 'main.ts Close' })
  await expect(manifestTab).toBeVisible()
  await expect(sourceTab).toBeVisible()
  const editorRows = source.locator('.EditorRows')
  await expect(editorRows).toContainText('Hello World')

  await manifestTab.click()
  const editorRows2 = source.locator('.EditorRows')
  await expect(editorRows2).toContainText('"id"')
  await sourceTab.click()
  const editorRows3 = source.locator('.EditorRows')
  await expect(editorRows3).toContainText('Hello World')

  await resetSample(page)
  await expect(source.getByRole('tab', { name: 'extension.json Close' })).toBeVisible()
  await expect(source.getByRole('tab', { name: 'main.ts Close' })).toBeVisible()
  const editorRows4 = source.locator('.EditorRows')
  await expect(editorRows4).toContainText('Hello World')
})
