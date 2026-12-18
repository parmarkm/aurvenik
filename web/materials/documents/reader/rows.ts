export interface Word {
  x: number
  y: number
  height: number
  text: string
  width?: number
}

function lineText(words: Word[]) {
  let right = -Infinity
  return words.sort((a, b) => a.x - b.x).map(({ text, x, width, height }) => {
    // PDF glyph runs may be split inside a single item code or decimal.
    const gap = x - right > height * 0.1 ? ' ' : ''
    right = width === undefined ? -Infinity : x + width
    return gap + text
  }).join('').replace(/\s+/g, ' ').trim()
}

// Invoices often paint each column separately. Recover rows before reading prices.
export function joinRows(words: Word[]) {
  const lines: Word[][] = []
  for (const word of [...words].sort((a, b) => a.y - b.y)) {
    if (!word.text.trim()) continue
    const row = lines.at(-1)
    if (!row || word.y - row[0].y > 0.55 * Math.max(row[0].height, word.height)) {
      lines.push([word])
    } else {
      row.push(word)
    }
  }
  return lines.map(lineText).join('\n')
}
