const whitespace = /\s+/u

export const countWords = (text: string): number => {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(whitespace).length : 0
}
