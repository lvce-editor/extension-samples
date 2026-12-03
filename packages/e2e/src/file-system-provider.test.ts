import { expect, test, type Locator } from '@playwright/test'
import { selectSample } from './PlaygroundControls.ts'

const sharedWorkerUrl = /(?:renderer|editor|mainArea)WorkerMain/
const findWidgetUrl = /\/extension-samples\/find-widget\/$/
const dialogUrl = /\/extension-samples\/dialog\/$/
const unresolvedMemfsImports = /from ["'](?:memfs|node:)/

test.beforeEach(async ({ page }) => {
  await page.goto('/extension-samples/file-system-provider/')
  const editor2 = page.locator('#source-ide .Editor')
  await expect(editor2).toHaveCount(1, { timeout: 30_000 })
  const editor3 = page.locator('#preview-ide .Editor')
  await expect(editor3).toHaveCount(1, { timeout: 30_000 })
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true')
})

test('opens two real LVCE editors with TypeScript highlighting and the file-system preview', async ({ page }, testInfo) => {
  await expect(page).toHaveTitle('File System Provider · Lvce Editor Extension Samples')
  const statusBarItem = page.locator('#source-ide .StatusBarItem').filter({ hasText: 'Sample:' })
  await expect(statusBarItem).toHaveText('Sample: File System Provider')

  const workbench = page
  await expect(workbench.getByRole('tab', { name: 'main.ts' })).toBeVisible()
  await expect(workbench.getByRole('tab', { name: 'README.md' })).toBeVisible()
  const keywordImport = workbench.locator('.Editor').nth(0).locator('.Token.KeywordImport').nth(0)
  await expect(keywordImport).toHaveText('import')
  const previewEditor = workbench.locator('.Editor').nth(1)
  await expect(previewEditor).toContainText('# Hello from memfs')
  const targetLocator2 = workbench.locator('iframe')
  await expect(targetLocator2).toHaveCount(0)
  const statusBar = workbench.locator('.TitleBar:visible, .ActivityBar:visible, .StatusBar:visible')
  await expect(statusBar).toHaveCount(2)
  const statusBar2 = page.locator('#source-ide .StatusBar')
  await expect(statusBar2).toBeVisible()
  const statusBar3 = page.locator('#preview-ide .StatusBar')
  await expect(statusBar3).toBeVisible()
  const explorer = page.locator('#source-ide .Explorer')
  await expect(explorer).toBeVisible()
  const explorer2 = page.locator('#preview-ide .Explorer')
  await expect(explorer2).toBeVisible()
  const sourceIde = page.locator('#source-ide').getByRole('treeitem', { exact: true, name: 'extension.json' })
  await expect(sourceIde).toBeVisible()
  const previewIde = page.locator('#preview-ide').getByRole('treeitem', { exact: true, name: 'README.md' })
  await expect(previewIde).toBeVisible()
  await testInfo.attach('side-by-side-ides', { body: await page.screenshot(), contentType: 'image/png' })
})

test('uses readable sample titles on direct navigation, selection and reload', async ({ page }) => {
  await page.goto('/extension-samples/find-widget/')
  await expect(page).toHaveURL(findWidgetUrl)
  const editor4 = page.locator('#source-ide .Editor')
  await expect(editor4).toHaveCount(1, { timeout: 30_000 })
  const editor5 = page.locator('#preview-ide .Editor')
  await expect(editor5).toHaveCount(1, { timeout: 30_000 })
  const targetLocator3 = page.locator('body')
  await expect(targetLocator3).toHaveAttribute('data-playground-ready', 'true')
  await expect(page).toHaveTitle('Find Widget · Lvce Editor Extension Samples')

  await selectSample(page, 'Dialog')
  await expect(page).toHaveURL(dialogUrl)
  await expect(page).toHaveTitle('Dialog · Lvce Editor Extension Samples')
  await page.reload()
  const editor6 = page.locator('#source-ide .Editor')
  await expect(editor6).toHaveCount(1, { timeout: 30_000 })
  const editor7 = page.locator('#preview-ide .Editor')
  await expect(editor7).toHaveCount(1, { timeout: 30_000 })
  const targetLocator4 = page.locator('body')
  await expect(targetLocator4).toHaveAttribute('data-playground-ready', 'true')
  await expect(page).toHaveTitle('Dialog · Lvce Editor Extension Samples')
})

test('runs the built-in ESLint extension in the source editor', async ({ page }) => {
  const workbench = page
  const sourceEditor = workbench.locator('.Editor').nth(0)
  await sourceEditor.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.insertText('debugger;')

  const editorRow = sourceEditor.locator('.EditorRow').nth(0)
  await expect(editorRow).toContainText('debugger;')
  const diagnosticError = sourceEditor.locator('.LayerDiagnostics .DiagnosticError')
  await expect(diagnosticError).toHaveCount(1, { timeout: 20_000 })
  const diagnosticError2 = page.locator('#preview-ide .DiagnosticError')
  await expect(diagnosticError2).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  const diagnosticError3 = sourceEditor.locator('.LayerDiagnostics .DiagnosticError')
  await expect(diagnosticError3).toHaveCount(0)
})

test('saving TypeScript reloads the provider without replacing the preview editor', async ({ page }) => {
  const workbench = page
  const source = page.locator('#source-ide')
  await source.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await source.getByRole('treeitem', { exact: true, name: 'instructions.ts' }).click()
  await expect(source.getByRole('tab', { exact: true, name: 'instructions.ts Close' })).toBeVisible()
  const sourceEditor = source.locator('.Editor')
  const previewUid = await page.locator('#preview-ide .Editor').getAttribute('data-uid')
  await page.locator('#preview-ide').getByRole('treeitem', { exact: true, name: 'src' }).click()
  const previewIde2 = page.locator('#preview-ide').getByRole('treeitem', { exact: true, name: 'example.ts' })
  await expect(previewIde2).toBeVisible()
  const previewViews = await page.locator('#preview-ide .Viewlet').elementHandles()
  await page.locator('#preview-ide').evaluate((root) => {
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (
            node instanceof Element &&
            (node.matches('.TitleBar, .StatusBar, .ActivityBar') || node.querySelector('.TitleBar, .StatusBar, .ActivityBar'))
          ) {
            root.dataset.chromeRemounted = 'true'
          }
        }
      }
    })
    observer.observe(root, { childList: true, subtree: true })
  })
  const response = await page.request.get('/extension-samples/samples/file-system-provider/files.json')
  const files = await response.json()
  await sourceEditor.click()
  await sourceEditor.locator('textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(
    files['/src/instructions.ts'].replace('Edit this provider and save to rebuild the preview.', 'Edited live in LVCE: provider instructions.'),
  )
  await expect(sourceEditor).toContainText('Edited live in LVCE:')
  await page.keyboard.press('ControlOrMeta+s')
  const previewStatus = page.locator('#preview-status')
  await expect(previewStatus).toHaveText('Preview ready')
  const targetLocator5 = page.locator('body')
  await expect(targetLocator5).toHaveAttribute('data-preview-revision', '2')

  const previewEditor = workbench.locator('.Editor').nth(1)
  await expect(previewEditor).toContainText('Edited live in LVCE:', { timeout: 30_000 })
  await expect(previewEditor).toHaveAttribute('data-uid', previewUid!, { timeout: 1000 })
  for (const view of previewViews) {
    const result = await view.evaluate((element) => ({ className: (element as Element).className, connected: element.isConnected }))
    expect(result.connected, result.className).toBe(true)
  }
  const statusBar4 = page.locator('#preview-ide .StatusBar')
  await expect(statusBar4).toHaveCount(1)
  const statusBar5 = page.locator('#preview-ide .StatusBar').getByRole('button', { exact: true, name: 'Preview' })
  await expect(statusBar5).toHaveCount(1)
  const previewIde3 = page.locator('#preview-ide').getByRole('treeitem', { exact: true, name: 'example.ts' })
  await expect(previewIde3).toBeVisible()
})

test('rebuilds an imported file repeatedly without replacing the source IDE or shared workers', async ({ page }, testInfo) => {
  const source = page.locator('#source-ide')
  const preview = page.locator('#preview-ide')
  await page.evaluate(() => {
    globalThis.addEventListener('lvce-file-saved', (event) => {
      const { applicationId, uri } = (event as CustomEvent<{ applicationId: string; uri: string }>).detail
      globalThis.document.body.dataset.lastSavedApplication = applicationId
      globalThis.document.body.dataset.lastSavedUri = uri
    })
  })
  await source.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await source.getByRole('treeitem', { exact: true, name: 'instructions.ts' }).click()
  await expect(source.getByRole('tab', { exact: true, name: 'instructions.ts Close' })).toBeVisible()
  const sourceUid = await source.locator('.Editor').getAttribute('data-uid')
  const previewUid = await preview.locator('.Editor').getAttribute('data-uid')
  const sharedWorkers = page.workers().filter((worker) => sharedWorkerUrl.test(worker.url()))
  expect(sharedWorkers.length).toBeGreaterThan(0)
  const runtimeResponse = await page.request.get('/extension-samples/runtime.json')
  const { entry } = await runtimeResponse.json()
  const readSavedInstructions = (): Promise<string> =>
    page.evaluate(async (entry) => {
      const renderer = await import(entry)
      return renderer.executeCommand('Application.execute', 'source', 'FileSystem.readFile', 'sample-source:///sample/src/instructions.ts')
    }, entry)
  const timings: number[] = []
  for (let index = 1; index <= 3; index++) {
    await source.locator('.Editor').click()
    await source.locator('.Editor textarea').focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(`export const instructions = 'Imported file revision ${index}'`)
    await page.keyboard.press('ControlOrMeta+s')
    const targetLocator6 = page.locator('body')
    await expect(targetLocator6).toHaveAttribute('data-last-saved-application', 'source')
    const targetLocator7 = page.locator('body')
    await expect(targetLocator7).toHaveAttribute('data-last-saved-uri', 'sample-source:///sample/src/instructions.ts')
    await expect.poll(readSavedInstructions, { timeout: 30_000 }).toContain(`Imported file revision ${index}`)
    const previewStatus2 = page.locator('#preview-status')
    await expect(previewStatus2).toHaveText('Preview ready')
    const targetLocator8 = page.locator('body')
    await expect(targetLocator8).toHaveAttribute('data-preview-revision', String(index + 1), { timeout: 30_000 })
    const editor8 = preview.locator('.Editor')
    await expect(editor8).toContainText(`Imported file revision ${index}`, { timeout: 30_000 })
    const editor9 = source.locator('.Editor')
    await expect(editor9).toHaveAttribute('data-uid', sourceUid!)
    const editor10 = preview.locator('.Editor')
    await expect(editor10).toHaveAttribute('data-uid', previewUid!)
    const editor11 = source.locator('.Editor textarea')
    await expect(editor11).toBeFocused()
    for (const worker of sharedWorkers) expect(page.workers()).toContain(worker)
    const ids = await page.locator('[id]').evaluateAll((elements) => elements.map((element) => element.id))
    expect(new Set(ids).size).toBe(ids.length)
    const uids = await page.locator('.Viewlet[data-uid]').evaluateAll((elements) => elements.map((element) => element.dataset.uid))
    expect(new Set(uids).size).toBe(uids.length)
    timings.push(Number(await page.locator('body').getAttribute('data-preview-build-ms')))
  }
  await testInfo.attach('warm-preview-rebuilds-ms', { body: JSON.stringify(timings), contentType: 'application/json' })
  await page.reload()
  const editor12 = preview.locator('.Editor')
  await expect(editor12).toContainText('Imported file revision 3', { timeout: 30_000 })
  const generatedBundles = await page.evaluate(async () => {
    const cache = await globalThis.caches.open('lvce-playground-generated-bundles')
    const keys = await cache.keys()
    return Promise.all(keys.map(async (key) => (await cache.match(key))!.text()))
  })
  const latestBundle = generatedBundles.find((bundle) => bundle.includes('Imported file revision 3'))
  expect(latestBundle).toBeDefined()
  expect(latestBundle).not.toMatch(unresolvedMemfsImports)
})

test('a compile error keeps the last working preview and saving a correction recovers', async ({ page }) => {
  const source = page.locator('#source-ide')
  const preview = page.locator('#preview-ide')
  await source.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.insertText('const broken = ;\n')
  const editor13 = source.locator('.Editor')
  await expect(editor13).toContainText('const broken = ;')
  await page.keyboard.press('ControlOrMeta+s')
  const previewStatus3 = page.locator('#preview-status')
  await expect(previewStatus3).toContainText('Build failed')
  const editor14 = preview.locator('.Editor')
  await expect(editor14).toContainText('Hello from memfs')
  await page.keyboard.press('ControlOrMeta+z')
  await page.keyboard.press('ControlOrMeta+s')
  const previewStatus4 = page.locator('#preview-status')
  await expect(previewStatus4).toHaveText('Preview ready')
  const targetLocator9 = page.locator('body')
  await expect(targetLocator9).toHaveAttribute('data-preview-revision', '2')
})

test('editing the provider workspace does not save or rebuild the source application', async ({ page }) => {
  const preview = page.locator('#preview-ide')
  const source = page.locator('#source-ide')
  await preview.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('Written through the sample filesystem provider')
  await page.keyboard.press('ControlOrMeta+s')
  const editor15 = preview.locator('.Editor')
  await expect(editor15).toContainText('Written through the sample filesystem provider')
  await expect(preview.getByRole('tab', { exact: true, name: 'README.md Close' })).toBeVisible()
  await preview.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await preview.getByRole('treeitem', { exact: true, name: 'example.ts' }).click()
  const editor16 = preview.locator('.Editor')
  await expect(editor16).toContainText('Hello from an extension file system')
  await preview.getByRole('treeitem', { exact: true, name: 'README.md' }).click()
  const editor17 = preview.locator('.Editor')
  await expect(editor17).toContainText('Written through the sample filesystem provider')
  const editor18 = source.locator('.Editor')
  await expect(editor18).toContainText('registerFileSystemProvider')
  const targetLocator10 = page.locator('body')
  await expect(targetLocator10).toHaveAttribute('data-preview-revision', '1')
})

for (const sampleId of ['code-actions', 'file-system-provider']) {
  test(`saves only the focused application after repeated pane switches (${sampleId})`, async ({ page }) => {
    await page.goto(`/extension-samples/${sampleId}/`)
    const targetLocator11 = page.locator('body')
    await expect(targetLocator11).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
    const source = page.locator('#source-ide')
    const preview = page.locator('#preview-ide')
    const sourceUri = 'sample-source:///sample/src/main.ts'
    const previewUri = sampleId === 'code-actions' ? 'memfs:///preview/example.txt' : 'sample-memfs:///README.md'
    const runtimeResponse = await page.request.get('/extension-samples/runtime.json')
    const { entry } = await runtimeResponse.json()
    const readFile = (applicationId: string, uri: string): Promise<string> =>
      page.evaluate(
        async ({ applicationId, entry, uri }) => {
          const renderer = await import(entry)
          return renderer.executeCommand('Application.execute', applicationId, 'FileSystem.readFile', uri)
        },
        { applicationId, entry, uri },
      )
    await page.evaluate(() => {
      const { document } = globalThis
      globalThis.addEventListener('lvce-file-saved', (event) => {
        const { applicationId, uri } = (event as CustomEvent<{ applicationId: string; uri: string }>).detail
        document.body.dataset.lastSavedApplication = applicationId
        document.body.dataset.lastSavedUri = uri
      })
    })

    const replaceText = async (root: Locator, text: string): Promise<void> => {
      await root.locator('.Editor').click()
      await root.locator('.Editor textarea').focus()
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.insertText(text)
      await page.keyboard.press('ControlOrMeta+Home')
    }
    for (let revision = 1; revision <= 2; revision++) {
      const savedSource = await readFile('source', sourceUri)
      const savedPreview = await readFile('preview', previewUri)
      const sourceText = `const paneRevision${revision}=${revision};\n${savedSource}`
      const previewText = `Saved preview revision ${revision}\n`
      await replaceText(source, sourceText)
      const maskIconCircleFilled = source.locator('.EditorTabCloseButton .MaskIconCircleFilled')
      await expect(maskIconCircleFilled).toHaveCount(1)
      await replaceText(preview, previewText)
      const maskIconCircleFilled2 = preview.locator('.EditorTabCloseButton .MaskIconCircleFilled')
      await expect(maskIconCircleFilled2).toHaveCount(1)
      await page.keyboard.press('ControlOrMeta+s')

      const targetLocator12 = page.locator('body')
      await expect(targetLocator12).toHaveAttribute('data-last-saved-application', 'preview')
      const targetLocator13 = page.locator('body')
      await expect(targetLocator13).toHaveAttribute('data-last-saved-uri', previewUri)
      await expect.poll(() => readFile('preview', previewUri)).toBe(previewText)
      expect(savedPreview).not.toBe(previewText)
      expect(await readFile('source', sourceUri)).toBe(savedSource)
      const maskIconCircleFilled3 = preview.locator('.EditorTabCloseButton .MaskIconCircleFilled')
      await expect(maskIconCircleFilled3).toHaveCount(0)
      const maskIconCircleFilled4 = source.locator('.EditorTabCloseButton .MaskIconCircleFilled')
      await expect(maskIconCircleFilled4).toHaveCount(1)
      const editorRow2 = source.locator('.EditorRow').nth(0)
      await expect(editorRow2).toHaveText(`const paneRevision${revision}=${revision};`)
      const targetLocator14 = page.locator('body')
      await expect(targetLocator14).toHaveAttribute('data-preview-revision', String(revision))

      await source.locator('.Editor').click()
      await source.locator('.Editor textarea').focus()
      await page.keyboard.press('ControlOrMeta+s')
      const targetLocator15 = page.locator('body')
      await expect(targetLocator15).toHaveAttribute('data-last-saved-application', 'source')
      const targetLocator16 = page.locator('body')
      await expect(targetLocator16).toHaveAttribute('data-last-saved-uri', sourceUri)
      const maskIconCircleFilled5 = source.locator('.EditorTabCloseButton .MaskIconCircleFilled')
      await expect(maskIconCircleFilled5).toHaveCount(0)
      const editorRow3 = source.locator('.EditorRow').nth(0)
      await expect(editorRow3).toHaveText(`const paneRevision${revision} = ${revision}`)
      await expect
        .poll(async () => {
          const content = await readFile('source', sourceUri)
          return content.split('\n', 1)[0]
        })
        .toBe(`const paneRevision${revision} = ${revision}`)
      const targetLocator17 = page.locator('body')
      await expect(targetLocator17).toHaveAttribute('data-preview-revision', String(revision + 1))
      const previewStatus5 = page.locator('#preview-status')
      await expect(previewStatus5).toHaveText('Preview ready')
    }
  })
}

test('reloads the currently open provider file without switching back to README', async ({ page }) => {
  const source = page.locator('#source-ide')
  const preview = page.locator('#preview-ide')
  await source.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await source.getByRole('treeitem', { exact: true, name: 'file-system-provider.ts' }).click()
  await expect(source.getByRole('tab', { exact: true, name: 'file-system-provider.ts Close' })).toBeVisible()
  await preview.getByRole('treeitem', { exact: true, name: 'src' }).click()
  await preview.getByRole('treeitem', { exact: true, name: 'example.ts' }).click()
  const editor19 = preview.locator('.Editor')
  await expect(editor19).toContainText('Hello from an extension file system')
  const previewUid = await preview.locator('.Editor').getAttribute('data-uid')
  const response = await page.request.get('/extension-samples/samples/file-system-provider/files.json')
  const files = await response.json()
  await source.locator('.Editor').click()
  await source.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(files['/src/file-system-provider.ts'].replace('Hello from an extension file system', 'Updated provider file'))
  await page.keyboard.press('ControlOrMeta+s')
  const editor20 = preview.locator('.Editor')
  await expect(editor20).toContainText('Updated provider file')
  const editor21 = preview.locator('.Editor')
  await expect(editor21).toHaveAttribute('data-uid', previewUid!)
  await expect(preview.getByRole('tab', { exact: true, name: 'example.ts Close' })).toHaveAttribute('aria-selected', 'true')
})

test('idle samples keep their tabs and preview unchanged', async ({ page }) => {
  await page.evaluate(() => {
    const { document } = globalThis
    document.body.dataset.idleSaves = '0'
    globalThis.addEventListener('lvce-file-saved', () => {
      document.body.dataset.idleSaves = String(Number(document.body.dataset.idleSaves) + 1)
    })
  })
  const tabs = await page.getByRole('tab').elementHandles()
  // eslint-disable-next-line sonarjs/no-fixed-wait-in-tests -- Observe a quiet interval for unsolicited saves.
  await page.waitForTimeout(3500)
  const targetLocator18 = page.locator('body')
  await expect(targetLocator18).toHaveAttribute('data-idle-saves', '0')
  const targetLocator19 = page.locator('body')
  await expect(targetLocator19).toHaveAttribute('data-preview-revision', '1')
  for (const tab of tabs) expect(await tab.evaluate((element) => element.isConnected)).toBe(true)
})

test('unchanged source save notifications do not rebuild the preview', async ({ page }) => {
  await page.evaluate(() => {
    const { CustomEvent } = globalThis
    globalThis.dispatchEvent(new CustomEvent('lvce-file-saved', { detail: { applicationId: 'source', uri: 'memfs:///sample/src/main.ts' } }))
  })
  // eslint-disable-next-line sonarjs/no-fixed-wait-in-tests -- Allow time for an unexpected preview rebuild to appear.
  await page.waitForTimeout(3500)
  const targetLocator20 = page.locator('body')
  await expect(targetLocator20).toHaveAttribute('data-preview-revision', '1')
})
