// PDF.js exposes the standalone image decoders without declarations.
declare module 'pdfjs-dist/image_decoders/pdf.image_decoders.mjs' {
  export function setVerbosityLevel(level: number): void
  export class JpegImage {
    width: number
    height: number
    parse(bytes: Uint8Array): void
    getData(options: { width: number, height: number, forceRGB: boolean }): Uint8ClampedArray
  }
}
