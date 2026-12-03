import { ESLint } from 'eslint'
import { expect, test } from '@jest/globals'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { samples } from '../src/samples.ts'

const root = resolve(import.meta.dirname, '../../..')
const suiteCount = 3

const violations = [
  ['@typescript-eslint/no-explicit-any', 'export type Unsafe = any'],
  ['@typescript-eslint/no-unsafe-return', 'export const unsafe = (): string => JSON.parse(\'"value"\')'],
  ['@typescript-eslint/no-floating-promises', "Promise.resolve('lint test')"],
  ['regex/hoist-regex', 'export const matchesSample = (value: string): boolean => /sample/.test(value)'],
  ['unicorn/no-for-each', '[1].forEach(value => value)'],
] as const
const invalidSource = violations.map(([, code]) => code).join(';\n')

export const registerSampleLintCases = (suiteIndex: number): void => {
  const eslint = new ESLint({ cwd: root })
  const suite = samples.filter((_, index) => index % suiteCount === suiteIndex)
  for (const sample of suite) {
    test(`${sample.id} rejects unsafe types, unhandled promises, and Unicorn violations`, async () => {
      const filePath = resolve(root, 'packages', sample.packageName, 'src/main.ts')
      const source = await readFile(filePath, 'utf8')
      const [baseline] = await eslint.lintText(source, { filePath })
      expect(baseline.messages).toEqual([])

      const [result] = await eslint.lintText(`${source}\n${invalidSource}\n`, { filePath })
      expect(result.fatalErrorCount).toBe(0)
      for (const [rule] of violations) {
        expect(result.messages).toContainEqual(expect.objectContaining({ ruleId: rule, severity: 2 }))
      }
    })
  }
}
