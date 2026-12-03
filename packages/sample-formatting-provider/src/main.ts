import { activate, registerFormattingProvider } from '@lvce-editor/api'

const main = async (): Promise<void> => {
  await activate()
  registerFormattingProvider({
    format(document) {
      const formatted = document.text
        .split('\n')
        .map((line) => {
          const trimmed = line.trim()
          const equals = trimmed.indexOf('=')
          return equals <= 0 ? trimmed : `${trimmed.slice(0, equals).trimEnd()} = ${trimmed.slice(equals + 1).trimStart()}`
        })
        .join('\n')
      return formatted === document.text ? [] : [{ endOffset: document.text.length, inserted: formatted, startOffset: 0 }]
    },
    id: 'sample-formatting',
    languageId: 'plaintext',
  })
}

main()
