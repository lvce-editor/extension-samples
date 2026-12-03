import { expect, test } from '@playwright/test'

for (const sample of ['source-control-provider', 'sidebar-counter', 'file-system-provider']) {
  test(`resizes the ${sample} preview without closing either sidebar`, async ({ page }) => {
    await page.goto(`/extension-samples/${sample}/`)
    const targetLocator = page.locator('body')
    await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
    const preview = page.locator('#preview-ide')
    const source = page.locator('#source-ide')
    const originalPreview = (await preview.boundingBox())!
    const originalSource = (await source.boundingBox())!
    // The old layout exposed the preview's sidebar sash at this middle boundary.
    const x = Math.ceil((originalSource.x + originalSource.width + originalPreview.x) / 2)
    const y = originalPreview.y + 100
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 100, y, { steps: 10 })
    await page.mouse.up()
    await expect.poll(async () => (await preview.boundingBox())!.width).toBeLessThan(originalPreview.width - 90)
    const sideBar = preview.locator('.SideBar')
    await expect(sideBar).toBeVisible()
    const sideBar2 = source.locator('.SideBar')
    await expect(sideBar2).toBeVisible()
    const editor = preview.locator('.Editor')
    await expect(editor).toHaveCount(1)

    const divider = page.getByRole('separator', { name: 'Resize source and preview' })
    await divider.focus()
    await page.keyboard.press('ArrowLeft')
    await expect.poll(async () => (await preview.boundingBox())!.width).toBeGreaterThan(originalPreview.width - 90)
    await divider.dblclick()
    await expect.poll(async () => Math.abs((await preview.boundingBox())!.width - originalPreview.width)).toBeLessThan(2)
    const sideBar3 = preview.locator('.SideBar')
    await expect(sideBar3).toBeVisible()

    await divider.focus()
    await page.keyboard.press('Home')
    await expect(divider).toHaveJSProperty('ariaValueNow', '20')
    await page.keyboard.press('ArrowLeft')
    await expect(divider).toHaveJSProperty('ariaValueNow', '20')
    await page.keyboard.press('End')
    await expect(divider).toHaveJSProperty('ariaValueNow', '80')
    await page.keyboard.press('ArrowRight')
    await expect(divider).toHaveJSProperty('ariaValueNow', '80')
    const sideBar4 = preview.locator('.SideBar')
    await expect(sideBar4).toBeVisible()
    const sideBar5 = source.locator('.SideBar')
    await expect(sideBar5).toBeVisible()

    for (const root of [source, preview]) {
      // The divider updates immediately; embedded layout follows via ResizeObserver.
      await expect
        .poll(async () => {
          const sidebar = (await root.locator('.SideBar').boundingBox())!
          const sash = (await root.locator('.SashSideBar').boundingBox())!
          const activityBar = root.locator('.ActivityBar:visible')
          const activityBarWidth = (await activityBar.count()) ? (await activityBar.boundingBox())!.width : 0
          return Math.abs(sash.x - sidebar.x - sidebar.width + activityBarWidth)
        })
        .toBeLessThan(3)
    }
  })
}
