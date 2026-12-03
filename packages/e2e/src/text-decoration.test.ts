import { expect, test, type Page } from '@playwright/test'
import { focusEditor } from './FocusEditor.ts'
import { resetSample } from './PlaygroundControls.ts'

const command = async (page: Page, label: string): Promise<void> => {
  await focusEditor(page)
  await page.keyboard.press('F1')
  const input = page.locator('#preview-ide .QuickPick input')
  await expect(input).toBeVisible()
  await input.fill(`>${label}`)
  const option = page.locator('#preview-ide .QuickPick').getByRole('option', { exact: true, name: label })
  await expect(option).toBeVisible()
  await option.click()
  const quickPick = page.locator('#preview-ide .QuickPick')
  await expect(quickPick).toBeHidden()
  // Removing the palette precedes its asynchronous editor focus restoration.
  const editor2 = page.locator('#preview-ide .Editor textarea')
  await expect(editor2).toBeFocused()
}

const focusPreview = async (page: Page): Promise<void> => {
  const editor = page.locator('#preview-ide .Editor')
  await editor.locator('.EditorRow').nth(0).click()
  await focusEditor(page)
  await page.keyboard.press('ControlOrMeta+Home')
}

const selectColumns = async (page: Page, start: number, end: number): Promise<void> => {
  await focusPreview(page)
  for (let index = 0; index < start; index++) await page.keyboard.press('ArrowRight')
  for (let index = start; index < end; index++) await page.keyboard.press('Shift+ArrowRight')
}

test('shows live TODO, keyword, and repeated-word decorations in the preview', async ({ page }) => {
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide .Editor')
  const decorations = preview.locator('.EditorTextDecoration')

  await expect(decorations).toHaveCount(1)
  const firstDecoration = decorations.nth(0)
  await expect(firstDecoration).toHaveCSS('background-color', 'rgb(224, 90, 51)')
  const editorTextDecoration = page.locator('#source-ide .EditorTextDecoration')
  await expect(editorTextDecoration).toHaveCount(0)

  await command(page, 'Sample: Highlight TODO Markers')
  await expect(decorations).toHaveCount(1)
  const firstDecoration2 = decorations.nth(0)
  await expect(firstDecoration2).toHaveCSS('background-color', 'rgb(224, 90, 51)')
  const editorTextDecoration2 = page.locator('#source-ide .EditorTextDecoration')
  await expect(editorTextDecoration2).toHaveCount(0)

  await command(page, 'Sample: Color Code Keywords')
  await expect(decorations).toHaveCount(2)
  const declaration = decorations.nth(0)
  const flowKeyword = decorations.nth(1)
  await expect(declaration).toHaveCSS('background-color', 'rgb(139, 92, 246)')
  await expect(flowKeyword).toHaveCSS('background-color', 'rgb(22, 139, 120)')

  await command(page, 'Sample: Find Repeated Words')
  await expect(decorations).toHaveCount(1)
  const firstDecoration3 = decorations.nth(0)
  await expect(firstDecoration3).toHaveCSS('background-color', 'rgb(212, 155, 22)')
  const textarea = preview.locator('textarea')
  await textarea.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Return the finished preview.\n')
  await expect(decorations).toHaveCount(0)
})

test('restores the initial TODO decoration when resetting the sample', async ({ page }) => {
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const decorations = page.locator('#preview-ide .EditorTextDecoration')
  await expect(decorations).toHaveCount(1)
  await command(page, 'Sample: Clear Underlines')
  await expect(decorations).toHaveCount(0)
  await resetSample(page)
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-preview-revision', '1')
  await expect(decorations).toHaveCount(1)
  const firstDecoration4 = decorations.nth(0)
  await expect(firstDecoration4).toHaveCSS('background-color', 'rgb(224, 90, 51)')
})

test('underlines empty, repeated, overlapping and multiline selections without editing text', async ({ page }) => {
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide .Editor')
  const underlines = preview.locator('.EditorTextDecoration')
  const original = ['TODO: choose a bright color', 'const plan = "small samples"', 'return the the finished preview.', '']
  const editorRow = preview.locator('.EditorRow')
  await expect(editorRow).toHaveText(original)
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)
  await focusPreview(page)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(0)

  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)
  const firstUnderline = underlines.nth(0)
  await expect(firstUnderline).toHaveCSS('background-color', 'rgb(255, 0, 0)')
  const firstUnderline2 = underlines.nth(0)
  await expect(firstUnderline2).toHaveCSS('height', '2px')
  const targetLocator9 = await underlines.nth(0).evaluate((element) => element.getBoundingClientRect().width)
  expect(targetLocator9).toBeGreaterThan(0)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)

  await selectColumns(page, 3, 9)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(2)
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)

  await focusPreview(page)
  await page.keyboard.press('Shift+ArrowDown')
  for (let index = 0; index < 6; index++) await page.keyboard.press('Shift+ArrowRight')
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(2)
  const editorRow2 = preview.locator('.EditorRow')
  await expect(editorRow2).toHaveText(original)
  const editorTextDecoration3 = page.locator('#source-ide .EditorTextDecoration')
  await expect(editorTextDecoration3).toHaveCount(0)
  const diagnostic2 = preview.locator('.Diagnostic')
  await expect(diagnostic2).toHaveCount(0)

  await preview.locator('textarea').focus()
  await page.keyboard.insertText('Edited')
  await expect(underlines).toHaveCount(0)
  const editorRow3 = preview.locator('.EditorRow').nth(0)
  await expect(editorRow3).toContainText('Edited')
})

test('disposal clears output and rebuilding resets registrations and stale underlines', async ({ page }) => {
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide .Editor')
  const underlines = preview.locator('.EditorTextDecoration')
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)
  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)
  await command(page, 'Sample: Dispose Underlines')
  await expect(underlines).toHaveCount(0)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(0)

  const response = await page.request.get('/extension-samples/samples/text-decoration/files.json')
  const files = await response.json()
  const runtimeResponse = await page.request.get('/extension-samples/runtime.json')
  const { entry } = await runtimeResponse.json()
  const sourceState = async (): Promise<{ selections: readonly number[]; text: string }> =>
    page.evaluate(async (entry) => {
      const renderer = await import(entry)
      const [document, selections] = await Promise.all([
        renderer.executeCommand('Application.execute', 'source', 'GetActiveEditor.getTextDocument'),
        renderer.executeCommand('Application.execute', 'source', 'GetActiveEditor.getSelections'),
      ])
      return { selections, text: document.text }
    }, entry)
  const rebuild = async (color: string, revision: string): Promise<void> => {
    await focusEditor(page, 'source')
    const { text } = await sourceState()
    const lines = text.split('\n')
    await page.keyboard.press('ControlOrMeta+a')
    await expect
      .poll(async () => {
        const { selections } = await sourceState()
        return selections
      })
      .toEqual([0, 0, lines.length - 1, lines.at(-1)!.length])
    const replacement = files['/src/main.ts'].replace('#ff0000', () => color)
    await page.keyboard.insertText(replacement)
    await expect
      .poll(async () => {
        const { text } = await sourceState()
        return text
      })
      .toBe(replacement)
    await page.keyboard.press('ControlOrMeta+s')
    const targetLocator6 = page.locator('body')
    await expect(targetLocator6).toHaveAttribute('data-preview-revision', revision)
    const previewStatus = page.locator('#preview-status')
    await expect(previewStatus).toHaveText('Preview ready')
  }
  await rebuild('#0000ff', '2')
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)
  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)
  await expect(underlines).toHaveCSS('background-color', 'rgb(0, 0, 255)')
  await rebuild('#00ff00', '3')
  await expect(underlines).toHaveCount(1)
  const firstUnderline3 = underlines.nth(0)
  await expect(firstUnderline3).toHaveCSS('background-color', 'rgb(224, 90, 51)')
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)
  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)
  await expect(underlines).toHaveCSS('background-color', 'rgb(0, 255, 0)')
})

test('keeps underlines after appending and follows text when lines are inserted or deleted above', async ({ page }) => {
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator7 = page.locator('body')
  await expect(targetLocator7).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const editor = page.locator('#preview-ide .Editor')
  const textarea = editor.locator('textarea')
  const underlines = editor.locator('.EditorTextDecoration')
  const initialRowCount = await editor.locator('.EditorRow').count()
  await command(page, 'Sample: Clear Underlines')
  await expect(underlines).toHaveCount(0)
  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  await expect(underlines).toHaveCount(1)
  const originalUnderlineTop = await underlines.nth(0).evaluate((element) => element.getBoundingClientRect().top)
  const firstRowTop = await editor
    .locator('.EditorRow')
    .nth(0)
    .evaluate((element) => element.getBoundingClientRect().top)
  const underlineOffset = originalUnderlineTop - firstRowTop

  await textarea.focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  const editorRow4 = editor.locator('.EditorRow')
  await expect(editorRow4).toHaveCount(initialRowCount + 1)
  await expect(underlines).toHaveCount(1)

  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Enter')
  const editorRow5 = editor.locator('.EditorRow')
  await expect(editorRow5).toHaveCount(initialRowCount + 2)
  await expect(underlines).toHaveCount(1)
  const expectUnderlineOnRow = async (rowIndex: number): Promise<void> => {
    await expect
      .poll(async () => {
        const underlineTop = await underlines.nth(0).evaluate((element) => element.getBoundingClientRect().top)
        const rowTop = await editor
          .locator('.EditorRow')
          .nth(rowIndex)
          .evaluate((element) => element.getBoundingClientRect().top)
        return Math.abs(underlineTop - rowTop - underlineOffset)
      })
      .toBeLessThan(2)
  }
  await expectUnderlineOnRow(1)

  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Delete')
  const editorRow6 = editor.locator('.EditorRow')
  await expect(editorRow6).toHaveCount(initialRowCount + 1)
  await expect(underlines).toHaveCount(1)
  await expectUnderlineOnRow(0)
  await page.keyboard.press('Control+z')
  const editorRow7 = editor.locator('.EditorRow')
  await expect(editorRow7).toHaveCount(initialRowCount + 2)
  await expect(underlines).toHaveCount(1)
  await expectUnderlineOnRow(1)
  await page.keyboard.press('Control+Shift+z')
  const editorRow8 = editor.locator('.EditorRow')
  await expect(editorRow8).toHaveCount(initialRowCount + 1)
  await expect(underlines).toHaveCount(1)
  await expectUnderlineOnRow(0)
})

test('custom underlines coexist with links, diagnostics, line and gutter decorations', async ({ page }) => {
  const response = await page.request.get('/extension-samples/samples/text-decoration/files.json')
  const files = await response.json()
  files['/src/main.ts'] = files['/src/main.ts']
    .replace(
      '  activate,',
      '  activate,\n  registerDiagnosticProvider,\n  registerEditorLineDecorationProvider,\n  registerEditorGutterDecorationProvider,',
    )
    .replace(
      '  await activate()',
      `  await activate()
  registerDiagnosticProvider({
    id: 'coexist.diagnostic', languageId: 'plaintext',
    provideDiagnostics: () => [{ columnIndex: 0, endColumnIndex: 6, endRowIndex: 0, rowIndex: 0, type: 'error', message: 'Existing diagnostic', source: 'coexist' }],
  })
  registerEditorLineDecorationProvider({ id: 'coexist.line', provideEditorLineDecoration: (_document, row) => row === 0 ? { text: 'Existing line decoration' } : undefined })
  registerEditorGutterDecorationProvider({ id: 'coexist.gutter', provideEditorGutterDecorations: () => [{ rowIndex: 0, type: 'modified' }] })`,
    )
  const manifest = JSON.parse(files['/extension.json'])
  manifest.activation.push('onEditorLineDecoration', 'onEditorGutterDecoration')
  manifest.diagnosticProviders = [{ id: 'coexist.diagnostic', languageId: 'plaintext' }]
  files['/extension.json'] = JSON.stringify(manifest)
  await page.addInitScript((workspace) => {
    localStorage.setItem('extension-samples:workspace:text-decoration', JSON.stringify(workspace))
  }, files)
  await page.goto('/extension-samples/text-decoration/')
  const targetLocator8 = page.locator('body')
  await expect(targetLocator8).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide .Editor')
  await preview.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('https://example.com\nsecond line\n')
  await focusPreview(page)
  const diagnosticError = preview.locator('.DiagnosticError')
  await expect(diagnosticError).toHaveCount(1)
  const editorGutterDecorationModified = preview.locator('.EditorGutterDecorationModified')
  await expect(editorGutterDecorationModified).toHaveCount(1)
  const editorLineDecoration = preview.locator('.EditorLineDecoration')
  await expect(editorLineDecoration).toHaveText('Existing line decoration')
  const link = preview.locator('.Link')
  await expect(link).toHaveText('https://example.com')
  await selectColumns(page, 0, 6)
  await command(page, 'Sample: Underline Selection')
  const editorTextDecoration4 = preview.locator('.EditorTextDecoration')
  await expect(editorTextDecoration4).toHaveCount(1)
  const diagnosticError2 = preview.locator('.DiagnosticError')
  await expect(diagnosticError2).toHaveCount(1)
  const link2 = preview.locator('.Link')
  await expect(link2).toHaveText('https://example.com')
  const editorGutterDecorationModified2 = preview.locator('.EditorGutterDecorationModified')
  await expect(editorGutterDecorationModified2).toHaveCount(1)
  const editorLineDecoration2 = preview.locator('.EditorLineDecoration')
  await expect(editorLineDecoration2).toHaveText('Existing line decoration')
  await command(page, 'Sample: Clear Underlines')
  const editorTextDecoration5 = preview.locator('.EditorTextDecoration')
  await expect(editorTextDecoration5).toHaveCount(0)
  const diagnosticError3 = preview.locator('.DiagnosticError')
  await expect(diagnosticError3).toHaveCount(1)
  const link3 = preview.locator('.Link')
  await expect(link3).toHaveText('https://example.com')
  const editorGutterDecorationModified3 = preview.locator('.EditorGutterDecorationModified')
  await expect(editorGutterDecorationModified3).toHaveCount(1)
  const editorLineDecoration3 = preview.locator('.EditorLineDecoration')
  await expect(editorLineDecoration3).toHaveText('Existing line decoration')
})
