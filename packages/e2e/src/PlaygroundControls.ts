import { expect, type Page } from '@playwright/test'

const regexSpecialCharacters = /[.*+?^${}()|[\]\\]/g

export const resetSample = async (page: Page): Promise<void> => {
  const reset = page.locator('#source-ide .StatusBarItem').filter({ hasText: 'Reset' })
  if (await reset.count()) {
    try {
      await reset.click({ timeout: 1000 })
      return
    } catch {
      // The status item can disappear during responsive layout changes.
    }
  }
  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('combobox', { name: 'Choose an extension sample' }).fill('Reset sample')
  await page.getByRole('option').filter({ hasText: 'Reset sample' }).click()
}

export const selectSample = async (page: Page, title: string): Promise<void> => {
  // The source toolbar appears before both embedded applications finish mounting.
  const targetLocator = page.locator('body')
  await expect(targetLocator).toHaveAttribute('data-playground-ready', 'true', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Choose a sample' }).click()
  await page.getByRole('combobox', { name: 'Choose an extension sample' }).fill(title)
  const escapedTitle = title.replaceAll(regexSpecialCharacters, '\\$&')
  await page.getByRole('option', { name: new RegExp(`^${escapedTitle}(?:\\s|$)`) }).click()
}
