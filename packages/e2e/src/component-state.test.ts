import { expect, test } from '@playwright/test'

const sourceControlTitle = /^Source Control$/
const explorerTitle = /^Explorer$/
const layoutTitle = /^Layout$/
const mainTitle = /^Main$/

test('opens and edits preview component state in the preview application', async ({ page }) => {
  await page.goto('/extension-samples/source-control-provider/')
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  const source = page.locator('#source-ide')
  const preview = page.locator('#preview-ide')
  const runtimeResponse = await page.request.get('/extension-samples/runtime.json')
  const { entry } = await runtimeResponse.json()
  await page.evaluate(async (entry) => {
    const { executeCommand } = await import(entry)
    await executeCommand('Application.execute', 'preview', 'Layout.showSecondarySideBar')
    await executeCommand('Application.execute', 'preview', 'Layout.openSecondarySideBarViewlet', 'ComponentState')
  }, entry)
  const card = preview.locator('.ComponentStateCard').filter({ has: page.locator('.ComponentStateCardTitle', { hasText: sourceControlTitle }) })
  await expect(card).toBeVisible()
  const uid = await card.getAttribute('data-uid')
  await card.click()
  const tabTitle = preview.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle).toHaveText(`${uid}.json`)
  const tabTitle2 = source.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle2).toHaveText('main.ts')
  const editor = preview.locator('.Editor')
  await expect(editor).toContainText('memfs:///preview/README.md')
  const componentStateCardTitle = preview.locator('.ComponentStateCardTitle').filter({ hasText: explorerTitle })
  await expect(componentStateCardTitle).toHaveCount(0)
  const componentStateCardTitle2 = preview.locator('.ComponentStateCardTitle').filter({ hasText: layoutTitle })
  await expect(componentStateCardTitle2).toHaveCount(1)
  const componentStateCardTitle3 = preview.locator('.ComponentStateCardTitle').filter({ hasText: mainTitle })
  await expect(componentStateCardTitle3).toHaveCount(1)
  const content = await page.evaluate(
    async ({ componentUid, entry }) => {
      const { executeCommand } = await import(entry)
      return executeCommand('Application.execute', 'preview', 'FileSystem.readFile', `live-component-state:///${componentUid}.json`)
    },
    { componentUid: uid, entry },
  )
  const state = JSON.parse(content)
  await preview.locator('.Editor textarea').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(`${JSON.stringify({ ...state, inputSource: 2, inputValue: 'preview component edit' }, null, 2)}\n`)
  await expect(preview.getByRole('textbox', { name: 'Source Control Input' })).toHaveValue('preview component edit')
  await page.keyboard.press('ControlOrMeta+s')
  const tabTitle3 = preview.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle3).toHaveText(`${uid}.json`)
  const tabTitle4 = source.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle4).toHaveText('main.ts')

  await page.evaluate(async (entry) => {
    const { executeCommand } = await import(entry)
    await executeCommand('Application.execute', 'source', 'Layout.showSecondarySideBar')
    await executeCommand('Application.execute', 'source', 'Layout.openSecondarySideBarViewlet', 'ComponentState')
  }, entry)
  const sourceCard = source.locator('.ComponentStateCard').filter({ has: page.locator('.ComponentStateCardTitle', { hasText: explorerTitle }) })
  await expect(sourceCard).toBeVisible()
  const sourceUid = await sourceCard.getAttribute('data-uid')
  await sourceCard.click()
  const tabTitle5 = source.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle5).toHaveText(`${sourceUid}.json`)
  const editor2 = source.locator('.Editor')
  await expect(editor2).toContainText('sample-source:///sample')
  const componentStateCardTitle4 = source.locator('.ComponentStateCardTitle').filter({ hasText: sourceControlTitle })
  await expect(componentStateCardTitle4).toHaveCount(0)
  const tabTitle6 = preview.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle6).toHaveText(`${uid}.json`)
  await card.click()
  const tabTitle7 = preview.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle7).toHaveText(`${uid}.json`)
  const tabTitle8 = source.locator('.MainTabSelected .TabTitle')
  await expect(tabTitle8).toHaveText(`${sourceUid}.json`)
})
