import { expect, test } from '@playwright/test'

const firstLineCursor = /^[-\d.]+px(?: 0px)?$/

for (const sample of [
  { action: 'Go to Definition', declaration: 'let new_color = blue', missing: 'No definition found', route: 'definition-provider' },
  { action: 'Go to Type Definition', declaration: 'type new_Color = string', missing: 'No type definition found', route: 'type-definition-provider' },
]) {
  test(`${sample.route} navigates to its declaration and handles unknown symbols`, async ({ page }) => {
    await page.goto(`/extension-samples/${sample.route}/`)
    const previewStatus = page.locator('#preview-status')
    await expect(previewStatus).toHaveText('Preview ready', { timeout: 30_000 })
    const editor = page.locator('#preview-ide .Editor')
    const source = page.locator('#source-ide .Editor')
    const sourceText = await source.locator('.EditorRow').allTextContents()
    const navigate = async (): Promise<void> => {
      const cursor = await editor.locator('.EditorCursor').boundingBox()
      if (!cursor) throw new Error('Preview cursor is missing before navigation')
      await page.mouse.click(cursor.x + 2, cursor.y + cursor.height / 2, { button: 'right' })
      const action = page.getByRole('menuitem', { exact: true, name: sample.action })
      await action.click()
      await expect(action).toBeHidden()
    }
    await editor.locator('textarea').focus()
    await navigate()
    await editor.locator('textarea').focus()
    const editorCursor = editor.locator('.EditorCursor')
    await expect(editorCursor).toHaveCSS('translate', firstLineCursor)
    // Inserting at the resulting cursor proves the action reached the declaration.
    await page.keyboard.insertText('new_')
    const editorRow = editor.locator('.EditorRow').nth(0)
    await expect(editorRow).toHaveText(sample.declaration)
    const editorRow2 = source.locator('.EditorRow')
    await expect(editorRow2).toHaveText(sourceText)
    await page.keyboard.press('ControlOrMeta+z')
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Home')
    for (let index = 0; index < 7; index++) await page.keyboard.press('ArrowRight')
    // Finish queued movement and rendering before locating the context-menu target.
    await page.evaluate(async () => {
      const prefix = globalThis.document.body.dataset.routePrefix
      const response = await globalThis.fetch(`${prefix}/runtime.json`)
      const { entry } = await response.json()
      const renderer = await import(entry)
      await renderer.executeShortcut('Application.execute', 'preview', 'GetActiveEditor.getSelections')
    })
    await navigate()
    const editorMessage = page.locator('#preview-ide .EditorMessage')
    await expect(editorMessage).toContainText(sample.missing)
  })
}
