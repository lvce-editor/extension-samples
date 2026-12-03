import { expect, test, type Page } from '@playwright/test'

const sourceSelections = async (page: Page): Promise<unknown> => {
  const response = await page.request.get('/extension-samples/runtime.json')
  const { entry } = await response.json()
  return page.evaluate(async (entry) => {
    const renderer = await import(entry)
    return renderer.executeCommand('Application.execute', 'source', 'GetActiveEditor.getSelections')
  }, entry)
}

for (const restoredDraft of [false, true]) {
  test(`formats saved sample TypeScript with Prettier and persists it (restored draft: ${restoredDraft})`, async ({ page }) => {
    if (restoredDraft) {
      const response = await page.request.get('/extension-samples/samples/hover-provider/files.json')
      const files = await response.json()
      const packageJson = JSON.parse(files['/package.json'])
      delete packageJson.prettier
      files['/package.json'] = JSON.stringify(packageJson)
      await page.addInitScript((files) => {
        const key = 'extension-samples:workspace:hover-provider'
        if (!globalThis.localStorage.getItem(key)) globalThis.localStorage.setItem(key, JSON.stringify(files))
      }, files)
    }
    await page.goto('/extension-samples/hover-provider/')
    const targetLocator = page.locator('body')
    await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
    const source = page.locator('#source-ide')
    const editor = source.locator('.Editor')
    await editor.locator('.EditorRow').nth(0).click()
    await editor.locator('textarea').focus()
    await page.keyboard.press('ControlOrMeta+Home')
    await expect.poll(() => sourceSelections(page)).toEqual([0, 0, 0, 0])
    await page.keyboard.insertText('const message={text:"formatted on save"};')
    await expect.poll(() => sourceSelections(page)).toEqual([0, 41, 0, 41])
    await page.keyboard.press('Enter')
    const editorRow = editor.locator('.EditorRow').nth(0)
    await expect(editorRow).toHaveText('const message={text:"formatted on save"};')
    await page.keyboard.press('ControlOrMeta+s')
    const editorRow2 = editor.locator('.EditorRow').nth(0)
    await expect(editorRow2).toHaveText("const message = { text: 'formatted on save' }")
    await expect
      .poll(() =>
        page.evaluate(() => {
          const files = JSON.parse(globalThis.localStorage.getItem('extension-samples:workspace:hover-provider') || '{}')
          return files['/src/main.ts']?.split('\n', 1)[0]
        }),
      )
      .toBe("const message = { text: 'formatted on save' }")
    const targetLocator2 = page.locator('body')
    await expect(targetLocator2).toHaveAttribute('data-preview-revision', '2')
    const previewStatus = page.locator('#preview-status')
    await expect(previewStatus).toHaveText('Preview ready')
    await page.reload()
    const editorRow3 = editor.locator('.EditorRow').nth(0)
    await expect(editorRow3).toHaveText("const message = { text: 'formatted on save' }", { timeout: 30_000 })
  })
}

test('uses edited package settings for the next save', async ({ page }) => {
  await page.goto('/extension-samples/hover-provider/')
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const source = page.locator('#source-ide')
  await source.getByRole('treeitem', { exact: true, name: 'package.json' }).click()
  await expect(source.getByRole('tab', { exact: true, name: 'package.json Close' })).toHaveAttribute('aria-selected', 'true')
  const response = await page.request.get('/extension-samples/samples/hover-provider/files.json')
  const files = await response.json()
  const packageJson = JSON.parse(files['/package.json'])
  packageJson.prettier = { semi: true, singleQuote: false }
  await source.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(JSON.stringify(packageJson))
  await page.keyboard.press('ControlOrMeta+s')
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-preview-revision', '2')
  expect(
    await page.evaluate(
      () => JSON.parse(JSON.parse(globalThis.localStorage.getItem('extension-samples:workspace:hover-provider')!)['/package.json']).prettier,
    ),
  ).toEqual({ semi: true, singleQuote: false })
  await source.getByRole('tab', { exact: false, name: 'main.ts' }).click()
  await expect(source.getByRole('tab', { exact: true, name: 'main.ts Close' })).toHaveAttribute('aria-selected', 'true')
  await source.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.insertText("const message={text:'custom settings'}")
  await page.keyboard.press('Enter')
  await page.keyboard.press('ControlOrMeta+s')
  const editorRow4 = source.locator('.EditorRow').nth(0)
  await expect(editorRow4).toHaveText('const message = { text: "custom settings" };')
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-preview-revision', '3')
})
