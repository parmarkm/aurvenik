import { check } from './validation'

function stringEnd(source: string, start: number) {
  // The syntax has already passed JSON.parse. Skip escaped quotes without
  // growing the regular expression stack on a multi-megabyte base64 string.
  let end = source.indexOf('"', start + 1)
  for (;;) {
    let escapes = 0
    while (source[end - escapes - 1] === '\\') escapes++
    if (escapes % 2 === 0) return end
    end = source.indexOf('"', end + 1)
  }
}

function keyAt(source: string, start: number, end: number, keys: Set<string>) {
  let next = end + 1
  while (/\s/.test(source[next])) next++
  if (source[next] !== ':') return
  const key: string = JSON.parse(source.slice(start, end + 1))
  const path = `JSON character ${start + 1}`
  check(!keys.has(key), path, 'Remove the duplicate key.')
  check(!['__proto__', 'constructor', 'prototype'].includes(key), path, 'Remove the reserved key.')
  keys.add(key)
}

function uniqueKeys(source: string) {
  const stack: Set<string>[] = []
  const tokens = /["{}[\]]/g
  let token
  while ((token = tokens.exec(source))) {
    if (token[0] === '"') {
      const end = stringEnd(source, token.index)
      if (stack.length) keyAt(source, token.index, end, stack.at(-1)!)
      tokens.lastIndex = end + 1
    } else if (token[0] === '{' || token[0] === '[') {
      check(stack.length < 64, '$', 'Reduce the package nesting depth.')
      stack.push(new Set())
    } else stack.pop()
  }
}

function safeData(value: unknown) {
  if (typeof value === 'number') check(Number.isFinite(value), '$', 'Remove the out-of-range number.')
  if (typeof value === 'string') check(!value.includes('\0') && !/[\uD800-\uDFFF]/u.test(value), '$', 'Use valid Unicode text.')
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      safeData(key)
      safeData(child)
    }
  }
}

export function readJson(raw: Uint8Array): unknown {
  let source, value
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(raw)
    value = JSON.parse(source)
  } catch {
    check(false, '$', 'Choose a complete UTF-8 JSON file.')
  }
  uniqueKeys(source)
  safeData(value)
  return value
}
