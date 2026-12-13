import { endpointSchema } from '../../shared/settings'

export type Address = { url: string; port: string }

export function splitAddress(baseUrl: string): Address {
  const { protocol, hostname, port } = new URL(baseUrl)
  return { url: protocol + '//' + hostname, port: port || (protocol === 'https:' ? '443' : '80') }
}

// A pasted origin can contain its own port. Keep unsupported paths and credentials invalid.
export function splitPastedPort(fields: Address): Address {
  const input = withScheme(fields.url)
  if (/:\d+\/?$/.test(input) && endpointSchema.safeParse(input).success) return splitAddress(input)
  return fields
}

function withScheme(url: string) {
  const text = url.trim()
  return text.includes('://') ? text : 'http://' + text
}

export function serverAddress(fields: Address) {
  const { url, port } = splitPastedPort(fields)
  const parsed = endpointSchema.safeParse(withScheme(url))
  if (!parsed.success) return { error: 'Enter localhost or a private IP address, without a path.' }
  if (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535) {
    return { error: 'Enter a port from 1 to 65535.' }
  }
  const address = new URL(parsed.data)
  address.port = port
  return { baseUrl: address.origin }
}
