// The package exports its JS entry, but only exposes types under dist/.
declare module 'tesseract-wasm' {
  export const createOCREngine: typeof import('../../../../node_modules/tesseract-wasm/dist').createOCREngine
  export const supportsFastBuild: typeof import('../../../../node_modules/tesseract-wasm/dist').supportsFastBuild
}
