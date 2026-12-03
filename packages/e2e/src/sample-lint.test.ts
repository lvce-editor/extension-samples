import { expect, test } from '@playwright/test'

for (const sample of ['file-system-provider', 'source-control-provider']) {
  test(`${sample} workspace exposes one self-contained ESLint config`, async ({ page }) => {
    const response = await page.request.get(`/extension-samples/samples/${sample}/files.json`)
    const files = await response.json()
    const configPaths = Object.keys(files).filter((path) => path.endsWith('/eslint.config.js'))
    expect(configPaths).toEqual(['/eslint.config.js'])
    expect(files).not.toHaveProperty('/eslint.samples.config.js')
    expect(files['/eslint.config.js']).not.toContain('eslint.samples.config.js')
  })

  for (const [rule, code] of [
    ['no-explicit-any', 'export type Unsafe = any'],
    ['no-non-null-assertion', 'String([1].at(0)!)'],
    ['unicorn/no-for-each', '[1].forEach(value => value)'],
  ]) {
    test(`${sample} reports ${rule} and clears it after undo`, async ({ page }) => {
      await page.goto(`/extension-samples/${sample}/`)
      const targetLocator = page.locator('body')
      await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
      const sourceEditor = page.locator('#source-ide .Editor')
      const diagnostics = sourceEditor.locator('.LayerDiagnostics .DiagnosticError')
      await expect(diagnostics).toHaveCount(0)
      await sourceEditor.locator('textarea').focus()
      await page.keyboard.press('ControlOrMeta+End')
      await page.keyboard.insertText(`\n${code}\n`)
      await expect(diagnostics).toHaveCount(1, { timeout: 20_000 })
      const diagnosticError = page.locator('#preview-ide .DiagnosticError')
      await expect(diagnosticError).toHaveCount(0)
      await page.keyboard.press('ControlOrMeta+z')
      await expect(diagnostics).toHaveCount(0)
    })
  }
}
