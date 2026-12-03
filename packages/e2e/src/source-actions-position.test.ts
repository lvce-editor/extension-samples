import { expect, test } from '@playwright/test'
import { focusEditor } from './FocusEditor.ts'

// Two TypeScript 7 source requests take about 19 seconds each, plus preview and layout checks.
test.describe.configure({ timeout: 90_000 })

test('positions empty source actions next to the cursor in the embedded editor', async ({ page }) => {
  await page.goto('/extension-samples/hello-world/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })

  const assertSourceActionsPosition = async (rootId: string, clickEditor = true): Promise<void> => {
    const root = page.locator(`#${rootId}-ide`)
    const editor = root.locator('.Editor')
    if (clickEditor) await editor.locator('.EditorRow').nth(0).click()
    await focusEditor(page, rootId)
    await page.keyboard.press('ControlOrMeta+.')

    const actions = root.getByRole('listbox')
    if (rootId === 'source') {
      await expect(actions).toContainText('Organize Imports', { timeout: 30_000 })
    } else {
      const message = root.locator('.EditorMessageText')
      await expect(message).toHaveText('No code actions available')
    }
    const popupBox = await root.locator('.EditorMessage, .EditorSourceActions').boundingBox()
    const cursorBox = await editor.locator('.EditorCursor').boundingBox()
    expect(cursorBox).not.toBeNull()
    expect(popupBox).not.toBeNull()
    expect(Math.abs(popupBox!.x - cursorBox!.x)).toBeLessThan(6)
    expect(Math.abs(popupBox!.y - (cursorBox!.y + cursorBox!.height))).toBeLessThan(2)
    await page.keyboard.press('Escape')
  }

  await assertSourceActionsPosition('source')
  await assertSourceActionsPosition('preview')

  const preview = page.locator('#preview-ide')
  const originalPreview = (await preview.boundingBox())!
  const source = page.locator('#source-ide')
  const originalSource = (await source.boundingBox())!
  const x = Math.ceil((originalSource.x + originalSource.width + originalPreview.x) / 2)
  const y = originalPreview.y + 100
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 100, y, { steps: 10 })
  await page.mouse.up()
  await expect.poll(async () => (await preview.boundingBox())!.width).toBeLessThan(originalPreview.width - 90)
  await assertSourceActionsPosition('preview')

  await page.addStyleTag({
    content: '.Playground { grid-template-rows: minmax(0, 1fr) }',
  })
  await expect.poll(async () => (await source.boundingBox())!.y).toBe(0)
  await assertSourceActionsPosition('source', false)
})
