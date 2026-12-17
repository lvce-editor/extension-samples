import { expect, test, type Worker } from '@playwright/test'
import { resetSample } from './PlaygroundControls.ts'

const compilerAsset = /\/assets\/(?:compiler\.js|esbuild\.wasm|api\.js)$/

for (const sample of ['file-system-provider', 'source-control-provider']) {
  test(`${sample} opens its precompiled preview without loading the compiler`, async ({ page }) => {
    const requests: string[] = []
    await page.route(compilerAsset, async (route) => {
      requests.push(route.request().url())
      await route.abort()
    })
    await page.goto(`/extension-samples/${sample}/`)
    const targetLocator = page.locator('body')
    await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
    const previewStatus = page.locator('#preview-status')
    await expect(previewStatus).toHaveText('Preview ready')
    const editor = page.locator('#source-ide .Editor')
    await expect(editor).toHaveCount(1)
    const editor2 = page.locator('#preview-ide .Editor')
    await expect(editor2).toContainText(sample === 'file-system-provider' ? 'Hello from memfs' : 'Source Control Preview')
    if (sample === 'source-control-provider') {
      const firstDecorationIcon = page.locator('#preview-ide .DecorationIcon').nth(0)
      await expect(firstDecorationIcon).toHaveJSProperty('naturalWidth', 16)
    }
    const previewWorker = page.workers().find((worker) => worker.url().endsWith(`/samples/${sample}/main.js`))
    expect(previewWorker?.url()).toBe(new URL(`/extension-samples/samples/${sample}/main.js`, page.url()).href)
    expect(requests).toEqual([])
    expect(page.workers().filter((worker) => worker.url().endsWith('/assets/compiler.js'))).toHaveLength(0)
  })
}

test('an unchanged saved workspace still uses the precompiled preview', async ({ page }) => {
  const response = await page.request.get('/extension-samples/samples/file-system-provider/files.json')
  const files = await response.json()
  await page.addInitScript((files) => {
    localStorage.setItem('extension-samples:workspace:file-system-provider', JSON.stringify(files))
  }, files)
  const requests: string[] = []
  page.on('request', (request) => {
    if (compilerAsset.test(request.url())) requests.push(request.url())
  })
  await page.goto('/extension-samples/file-system-provider/')
  const targetLocator2 = page.locator('body')
  await expect(targetLocator2).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const editor3 = page.locator('#preview-ide .Editor')
  await expect(editor3).toContainText('Hello from memfs')
  expect(requests).toEqual([])
})

test('loads the compiler on the first saved edit and restores edited drafts', async ({ page }) => {
  await page.goto('/extension-samples/file-system-provider/')
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const compilerWorkers = (): Worker[] => page.workers().filter((worker) => worker.url().endsWith('/assets/compiler.js'))
  expect(compilerWorkers()).toHaveLength(0)
  const response = await page.request.get('/extension-samples/samples/file-system-provider/files.json')
  const files = await response.json()
  const sourceTree = page.locator('#source-ide')
  await sourceTree.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await sourceTree.getByRole('treeitem', { exact: true, name: 'instructions.ts' }).click()
  await expect(sourceTree.getByRole('tab', { exact: true, name: 'instructions.ts Close' })).toBeVisible()
  const source = page.locator('#source-ide .Editor')
  const preview = page.locator('#preview-ide .Editor')
  for (let revision = 1; revision <= 2; revision++) {
    const existingCompiler = compilerWorkers().at(0)
    await source.locator('textarea').focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(
      files['/src/instructions.ts'].replace('Edit this provider and save to rebuild the preview.', () => `Lazy compiler revision ${revision}`),
    )
    await page.keyboard.press('ControlOrMeta+Home')
    await expect(source).toContainText(`Lazy compiler revision ${revision}`)
    if (revision === 1) expect(compilerWorkers()).toHaveLength(0)
    await page.keyboard.press('ControlOrMeta+s')
    await expect(preview).toContainText(`Lazy compiler revision ${revision}`, { timeout: 30_000 })
    expect(compilerWorkers()).toHaveLength(1)
    if (existingCompiler) expect(compilerWorkers()[0]).toBe(existingCompiler)
  }
  await page.reload()
  await expect(preview).toContainText('Lazy compiler revision 2', { timeout: 30_000 })
  expect(compilerWorkers()).toHaveLength(1)
  await resetSample(page)
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await expect(preview).toContainText('Hello from memfs')
  expect(compilerWorkers()).toHaveLength(0)
})
