import { expect, test } from 'vitest'
import { serverAddress, splitAddress, splitPastedPort } from './address'

test.each([
  ['localhost', '4000', 'http://localhost:4000'],
  ['http://127.0.0.1:4100', '4000', 'http://127.0.0.1:4100'],
  ['10.0.0.10:5050', '4000', 'http://10.0.0.10:5050'],
  ['https://192.168.0.1/', '443', 'https://192.168.0.1'],
  ['http://[::1]', '11434', 'http://[::1]:11434'],
])('handles typed and pasted origins for %s', (url, port, expected) => {
  expect(serverAddress({ url, port })).toEqual({ baseUrl: expected })
  expect(serverAddress(splitAddress(expected))).toEqual({ baseUrl: expected })
  expect(splitPastedPort({ url, port }).port).toBe(splitAddress(expected).port)
})

test.each(['', '0', '1.5', '1e3', '65536', '-1', 'abc'])('rejects invalid port %s', port => {
  expect(serverAddress({ url: 'localhost', port }).error).toContain('port')
})

test.each(['', 'http://user:pass@localhost:4000', 'http://localhost/chat', 'https://8.8.8.8', 'localhost#data'])(
  'rejects invalid URL %s', url => {
    expect(serverAddress({ url, port: '4000' }).error).toContain('localhost')
  },
)
