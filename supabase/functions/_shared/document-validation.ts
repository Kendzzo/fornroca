import { PDFDocument, PDFName } from 'npm:pdf-lib@1.17.1'
import { PNG } from 'npm:pngjs@7.0.0'
import jpeg from 'npm:jpeg-js@0.4.4'
import { Buffer } from 'node:buffer'

export async function inspectFile(bytes: Uint8Array, maxMb: number, pdfOnly = false) {
 if (!bytes.length || bytes.length > maxMb * 1024 * 1024) throw new Error('FILE_SIZE')
 const head = new TextDecoder('latin1').decode(bytes.slice(0, 16))
 if (head.startsWith('%PDF-')) {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: false })
  if (pdf.getPageCount() < 1 || pdf.getPageCount() > 30) throw new Error('PDF_PAGE_LIMIT')
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
   if ('has' in obj && typeof obj.has === 'function') {
    for (const key of ['JS', 'JavaScript', 'EmbeddedFiles', 'AA', 'OpenAction']) {
     if (obj.has(PDFName.of(key))) throw new Error('PDF_ACTIVE_CONTENT')
    }
   }
  }
  return { mime: 'application/pdf', extension: 'pdf' }
 }
 if (pdfOnly) throw new Error('PDF_REQUIRED')
 if (bytes[0] === 137 && head.slice(1, 4) === 'PNG') {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 24 || d.getUint32(16) * d.getUint32(20) > 24_000_000) throw new Error('IMAGE_TOO_LARGE')
  const png = PNG.sync.read(Buffer.from(bytes))
  if (png.width < 100 || png.height < 60) throw new Error('IMAGE_RESOLUTION')
  return { mime: 'image/png', extension: 'png' }
 }
 if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
  const image = jpeg.decode(bytes, { useTArray: true, maxResolutionInMP: 24, maxMemoryUsageInMB: 160 })
  if (image.width < 100 || image.height < 60) throw new Error('IMAGE_RESOLUTION')
  return { mime: 'image/jpeg', extension: 'jpg' }
 }
 throw new Error('UNSUPPORTED_FORMAT')
}

export function decodeSignature(dataUrl: string): Uint8Array {
 if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 1_500_000) throw new Error('INVALID_SIGNATURE')
 const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0))
 const d = new DataView(bytes.buffer)
 if (bytes.length < 24 || d.getUint32(16) * d.getUint32(20) > 4_000_000) throw new Error('INVALID_SIGNATURE')
 const image = PNG.sync.read(Buffer.from(bytes))
 let ink = 0, minX = image.width, maxX = 0, minY = image.height, maxY = 0
 for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
  const i = (y * image.width + x) * 4
  if (image.data[i + 3] > 20 && Math.min(image.data[i], image.data[i + 1], image.data[i + 2]) < 220) {
   ink++; minX = Math.min(x, minX); maxX = Math.max(x, maxX); minY = Math.min(y, minY); maxY = Math.max(y, maxY)
  }
 }
 if (ink < 30 || maxX - minX < 8 || maxY - minY < 3) throw new Error('EMPTY_SIGNATURE')
 return bytes
}
