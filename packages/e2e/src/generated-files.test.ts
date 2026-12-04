import type { Page } from '@playwright/test'
import { expect, test } from './FocusDiagnostics.ts'
import { focusEditor } from './FocusEditor.ts'
import { resetSample } from './PlaygroundControls.ts'
import { runCommand } from './RunCommand.ts'

const lodashImport = /from\s+['"]lodash['"];/
const unresolvedPackageImports = /from ["'](?:memfs|node:)/

const execute = async (page: Page, command: string, ...args: readonly unknown[]): Promise<any> => {
  const response = await page.request.get('/extension-samples/runtime.json')
  const { entry } = await response.json()
  return page.evaluate(
    async ({ args, command, entry }) => {
      const renderer = await import(entry)
      return renderer.executeCommand('Application.execute', 'source', command, ...args)
    },
    { args, command, entry },
  )
}

// Only visible editor rows are in the DOM; inspect the complete open document.
const sourceText = async (page: Page): Promise<string> => {
  const document = await execute(page, 'GetActiveEditor.getTextDocument')
  return document.text
}

const openGenerated = async (page: Page): Promise<void> => {
  const source = page.locator('#source-ide')
  await source.getByRole('treeitem', { exact: true, name: 'dist' }).click()
  await source.getByRole('treeitem', { exact: true, name: 'main.js' }).click()
  // Text can render before the new editor's asynchronous focus request arrives.
  const editor2 = source.locator('.Editor textarea')
  await expect(editor2).toBeFocused()
}

for (const sample of ['hello-world', 'file-system-provider']) {
  test(`${sample} lists and lazily opens the package bundle`, async ({ page }) => {
    const requests: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/dist/main.js')) requests.push(request.url())
    })
    await page.goto(`/extension-samples/${sample}/`)
    const targetLocator = page.locator('body')
    await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
    const sourceIde = page.locator('#source-ide').getByRole('treeitem', { exact: true, name: 'dist' })
    await expect(sourceIde).toBeVisible()
    expect(requests).toEqual([])
    await openGenerated(page)
    await expect.poll(() => sourceText(page)).toContain('@lvce-editor/api')
    if (sample === 'file-system-provider') {
      const generatedSource = await execute(page, 'FileSystem.readFile', 'sample-source:///sample/dist/main.js')
      expect(generatedSource).toContain('Hello from memfs')
      expect(generatedSource).not.toMatch(unresolvedPackageImports)
    } else {
      await expect.poll(() => sourceText(page)).toContain('Hello World!')
    }
    expect(requests.length).toBeGreaterThan(0)
    expect(page.workers().filter((worker) => worker.url().endsWith('/assets/compiler.js'))).toHaveLength(0)
    const editable = await execute(page, 'FileSystem.readDirWithFileTypes', 'memfs:///sample')
    await expect(execute(page, 'FileSystem.writeFile', 'sample-source:///sample/dist/main.js', 'overwrite')).rejects.toThrow('read-only')
    expect(editable.some((entry: { name: string }) => entry.name === 'dist')).toBe(false)
    expect(await page.evaluate((sample) => globalThis.localStorage.getItem(`extension-samples:workspace:${sample}`), sample)).toBeNull()
  })
}

test('generated output follows successful saves, survives failed builds, and resets with drafts', async ({ page }) => {
  await page.goto('/extension-samples/hello-world/')
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const response = await page.request.get('/extension-samples/samples/hello-world/files.json')
  const files = await response.json()
  const edited = files['/src/main.ts'].replaceAll('Hello World!', 'Generated revision!')
  const source = page.locator('#source-ide .Editor')
  await source.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(edited)
  await page.keyboard.press('ControlOrMeta+s')
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-preview-revision', '2')
  await openGenerated(page)
  await expect.poll(() => sourceText(page)).toContain('Generated revision!')
  await expect.poll(() => sourceText(page)).toContain('@lvce-editor/api')
  const notificationMessage = page.locator('#preview-ide .NotificationMessage').nth(-1)
  await expect(notificationMessage).toHaveText('Generated revision!')
  await runCommand(page, 'Sample: Hello World')
  const notificationMessage2 = page.locator('#preview-ide .NotificationMessage').nth(-1)
  await expect(notificationMessage2).toHaveText('Generated revision!')
  // Keep the generated editor open to exercise invalidation, including failed builds.
  await execute(page, 'FileSystem.writeFile', 'memfs:///sample/src/main.ts', 'export const broken = ;')
  const previewStatus = page.locator('#preview-status')
  await expect(previewStatus).toContainText('Error')
  await expect.poll(() => sourceText(page)).toContain('Generated revision!')
  await execute(page, 'FileSystem.writeFile', 'memfs:///sample/src/main.ts', edited.replace('Generated revision!', 'Next generated revision!'))
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-preview-revision', '3')
  await expect.poll(() => sourceText(page)).toContain('Next generated revision!')
  const cachedBundles = await page.evaluate(async () => {
    const cache = await globalThis.caches.open('lvce-playground-generated-bundles')
    const keys = await cache.keys()
    return Promise.all(
      keys.map(async (key) => {
        const response = await cache.match(key)
        return response!.text()
      }),
    )
  })
  expect(cachedBundles).toHaveLength(1)
  expect(cachedBundles[0]).toContain('Next generated revision!')

  const draft = await page.evaluate(() => JSON.parse(globalThis.localStorage.getItem('extension-samples:workspace:hello-world')!))
  expect(Object.keys(draft).some((path) => path.startsWith('/dist/'))).toBe(false)
  await page.reload()
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await openGenerated(page)
  await expect.poll(() => sourceText(page)).toContain('Next generated revision!')
  await resetSample(page)
  const targetLocator6 = page.locator('body')
  await expect(targetLocator6).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await openGenerated(page)
  await expect.poll(() => sourceText(page)).toContain('Hello World!')
  await expect.poll(() => sourceText(page)).not.toContain('Next generated revision!')
  expect(page.workers().filter((worker) => worker.url().endsWith('/assets/compiler.js'))).toHaveLength(0)
})

test('npm dependency is bundled in the static and edited previews', async ({ page }) => {
  await page.goto('/extension-samples/npm-dependency/')
  const targetLocator7 = page.locator('body')
  await expect(targetLocator7).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const preview = page.locator('#preview-ide')
  const notificationMessage3 = preview.locator('.NotificationMessage')
  await expect(notificationMessage3).toHaveText('2 + 3 = 5')

  const staticBundle = await page.request.get('/extension-samples/samples/npm-dependency/dist/main.js')
  const staticCode = await staticBundle.text()
  expect(staticBundle.ok()).toBe(true)
  expect(staticCode).toContain('LARGE_ARRAY_SIZE')
  expect(staticCode).not.toMatch(lodashImport)

  const response = await page.request.get('/extension-samples/samples/npm-dependency/files.json')
  const files = await response.json()
  const edited = files['/src/main.ts'].replace('add(2, 3)', 'add(2, 6)')
  const source = page.locator('#source-ide .Editor')
  await source.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(edited)
  await page.keyboard.press('ControlOrMeta+s')
  const targetLocator8 = page.locator('body')
  await expect(targetLocator8).toHaveAttribute('data-preview-revision', '2')
  const notificationMessage4 = preview.locator('.NotificationMessage').nth(-1)
  await expect(notificationMessage4).toHaveText('2 + 3 = 8')
  await openGenerated(page)
  await expect.poll(() => sourceText(page)).toContain('LARGE_ARRAY_SIZE')
  await expect.poll(() => sourceText(page)).not.toMatch(lodashImport)

  await page.reload()
  const targetLocator9 = page.locator('body')
  await expect(targetLocator9).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const notificationMessage5 = page.locator('#preview-ide .NotificationMessage').nth(-1)
  await expect(notificationMessage5).toHaveText('2 + 3 = 8')

  const unsupported = edited.replace("import { add } from 'lodash'", "import { add } from 'unshipped-package'")
  await execute(page, 'FileSystem.writeFile', 'memfs:///sample/src/main.ts', unsupported)
  const previewStatus2 = page.locator('#preview-status')
  await expect(previewStatus2).toContainText('Package is not shipped in the playground: unshipped-package')
  const notificationMessage6 = page.locator('#preview-ide .NotificationMessage').nth(-1)
  await expect(notificationMessage6).toHaveText('2 + 3 = 8')

  await resetSample(page)
  const targetLocator10 = page.locator('body')
  await expect(targetLocator10).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const notificationMessage7 = page.locator('#preview-ide .NotificationMessage').nth(-1)
  await expect(notificationMessage7).toHaveText('2 + 3 = 5')
})

test('source pane command palette shows the generated URL command with a label', async ({ page }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text())
  })

  await page.goto('/extension-samples/basic-vim/')
  const targetLocator11 = page.locator('body')
  await expect(targetLocator11).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await focusEditor(page, 'source')
  await page.keyboard.press('ControlOrMeta+Shift+p')

  const quickPick = page.locator('#source-ide .QuickPick')
  const input = quickPick.locator('input')
  await expect(input).toBeVisible()
  await input.fill('>Set generated output URL')
  await expect(quickPick.getByRole('option', { exact: true, name: 'Set generated output URL' })).toBeVisible()
  expect(warnings.some((warning) => warning.includes('sampleSource.setGeneratedUrl has missing label'))).toBe(false)
})
