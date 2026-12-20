import type { Reference } from '../../shared/reference'
import type { StudioBook, StudioInput, StudioPreview, StudioReceipt } from '../../shared/studio'
import { request } from '../request'
import { staffContext } from '../staff-storage'

const base = '/api/studio'
export const read = () => request<StudioBook>(base)
export const save = (input: StudioInput) => request<StudioReceipt>(base, input, 'PUT', 90000)
export const file = (id: string) => base + '/files/' + encodeURIComponent(id)
export const reference = (id: string) => request<Reference>(base + '/reference/' + encodeURIComponent(id))
export const cancel = (token: string) => request(base + '/preview/' + encodeURIComponent(token), {}, 'DELETE')

// Use the browser's native upload progress. Do not parse or stringify private JSON on the counter.
export function preview(siteId: string, data: File, signal: AbortSignal, progress: (percent: number) => void) {
  const context = staffContext()
  return new Promise<StudioPreview>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', base + '/preview?siteId=' + encodeURIComponent(siteId))
    xhr.responseType = 'json'
    xhr.timeout = 180000
    xhr.setRequestHeader('Content-Type', 'application/json')
    if (context) xhr.setRequestHeader('X-Aurvenik-Session', context)
    xhr.upload.onprogress = event => progress(Math.round(event.loaded * 100 / data.size))
    xhr.onload = () => {
      if (context !== staffContext()) return reject(new Error('The active account changed.'))
      if (xhr.status !== 200 || !xhr.response?.token) return reject(new Error(xhr.response?.message || 'Check the file.'))
      resolve(xhr.response)
    }
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Preview interrupted. Choose the file again.'))
    xhr.onabort = () => reject(new Error('Upload cancelled.'))
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(data)
  })
}
