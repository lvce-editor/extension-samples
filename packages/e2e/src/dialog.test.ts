import { expect, test } from '@playwright/test'
import { resetSample } from './PlaygroundControls.ts'
import { runCommand } from './RunCommand.ts'

test('warning dialog shows its content and supports confirming, reopening, and closing', async ({ page }) => {
  await page.goto('/extension-samples/dialog/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const dialog = page.locator('#preview-ide').getByRole('dialog')
  await expect(dialog).toBeVisible()
  const dialogHeading = dialog.locator('.DialogHeading')
  await expect(dialogHeading).toHaveText('Example Warning')
  const dialogMessage = dialog.locator('.DialogMessage')
  await expect(dialogMessage).toHaveText('This is a sample warning dialog. No files have been changed.')
  const maskIconWarning = dialog.locator('.DialogWarningIcon.MaskIconWarning')
  await expect(maskIconWarning).toBeVisible()
  const sourceIde = page.locator('#source-ide').getByRole('dialog')
  await expect(sourceIde).toHaveCount(0)
  await expect
    .poll(() =>
      page.locator('#preview-ide').evaluate((element) => {
        const parent = element.getBoundingClientRect()
        const popup = element.querySelector('[role=dialog]')!.getBoundingClientRect()
        return popup.left >= parent.left && popup.right <= parent.right && popup.top >= parent.top && popup.bottom <= parent.bottom
      }),
    )
    .toBe(true)
  await dialog.getByRole('button', { exact: true, name: 'OK' }).click()
  await expect(dialog).toBeHidden()
  await runCommand(page, 'Sample: Show Warning Dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.DialogClose').click()
  await expect(dialog).toBeHidden()
  const source = page.locator('#source-ide')
  await source.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await source.getByRole('treeitem', { exact: true, name: 'main.ts' }).click()
  const editor = source.locator('.Editor')
  const response = await page.request.get('/extension-samples/samples/dialog/files.json')
  const files = await response.json()
  await editor.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(`${files['/src/main.ts']}\n// Saved source change`)
  await page.keyboard.press('ControlOrMeta+s')
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-preview-revision', '2', { timeout: 30_000 })
  await expect(dialog).toBeHidden()
  const targetLocator3 = editor.locator('textarea')
  await expect(targetLocator3).toBeFocused()
  await page.reload()
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await expect(dialog).toBeVisible()
  await resetSample(page)
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await expect(dialog).toBeVisible()
})

test('information dialog shows its content and supports confirming and reopening in the preview', async ({ page }) => {
  await page.goto('/extension-samples/info-dialog/')
  const targetLocator6 = page.locator('body')
  await expect(targetLocator6).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const dialog = page.locator('#preview-ide').getByRole('dialog')
  await expect(dialog).toBeVisible()
  const dialogHeading2 = dialog.locator('.DialogHeading')
  await expect(dialogHeading2).toHaveText('Example Information')
  const dialogMessage2 = dialog.locator('.DialogMessage')
  await expect(dialogMessage2).toHaveText('This is a sample information dialog. No files have been changed.')
  const maskIconInfo = dialog.locator('.DialogInfoIcon.MaskIconInfo')
  await expect(maskIconInfo).toBeVisible()
  const sourceIde2 = page.locator('#source-ide').getByRole('dialog')
  await expect(sourceIde2).toHaveCount(0)
  await expect
    .poll(() =>
      page.locator('#preview-ide').evaluate((element) => {
        const parent = element.getBoundingClientRect()
        const popup = element.querySelector('[role=dialog]')!.getBoundingClientRect()
        return popup.left >= parent.left && popup.right <= parent.right && popup.top >= parent.top && popup.bottom <= parent.bottom
      }),
    )
    .toBe(true)
  await dialog.getByRole('button', { exact: true, name: 'OK' }).click()
  await expect(dialog).toBeHidden()
  await runCommand(page, 'Sample: Show Information Dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.DialogClose').click()
  await expect(dialog).toBeHidden()
})

test('error dialog shows its content and supports confirming and reopening in the preview', async ({ page }) => {
  await page.goto('/extension-samples/error-dialog/')
  const targetLocator7 = page.locator('body')
  await expect(targetLocator7).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const dialog = page.locator('#preview-ide').getByRole('dialog')
  await expect(dialog).toBeVisible()
  const dialogHeading3 = dialog.locator('.DialogHeading')
  await expect(dialogHeading3).toHaveText('Example Error')
  const dialogMessage3 = dialog.locator('.DialogMessage')
  await expect(dialogMessage3).toHaveText('This is a sample error dialog. No files have been changed.')
  const maskIconError = dialog.locator('.DialogErrorIcon.MaskIconError')
  await expect(maskIconError).toBeVisible()
  const sourceIde3 = page.locator('#source-ide').getByRole('dialog')
  await expect(sourceIde3).toHaveCount(0)
  await expect
    .poll(() =>
      page.locator('#preview-ide').evaluate((element) => {
        const parent = element.getBoundingClientRect()
        const popup = element.querySelector('[role=dialog]')!.getBoundingClientRect()
        return popup.left >= parent.left && popup.right <= parent.right && popup.top >= parent.top && popup.bottom <= parent.bottom
      }),
    )
    .toBe(true)
  await dialog.getByRole('button', { exact: true, name: 'OK' }).click()
  await expect(dialog).toBeHidden()
  await runCommand(page, 'Sample: Show Error Dialog')
  await expect(dialog).toBeVisible()
  await dialog.locator('.DialogClose').click()
  await expect(dialog).toBeHidden()
})
