import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1'

export type DocumentType = 'cameras' | 'rotation' | 'medical'
export type MedicalChoice = 'accept' | 'decline'

export interface WorkerIdentity {
  id: string
  full_name: string
  dni: string
}

export interface CorporateIdentity {
  company_name: string
  tax_id: string
  representative_name: string
  address: string
  territory: string
}

interface TemplateInput {
  bytes: Uint8Array
  worker: WorkerIdentity
  signedAt?: Date
  signaturePng?: Uint8Array
}

const REQUIRED_FIELDS = [
  'trabajador_nombre_1', 'trabajador_nombre_2',
  'trabajador_dni_1', 'trabajador_dni_2',
  'fecha_firma_1', 'fecha_firma_2',
] as const

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes)
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function madridDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} — ${get('hour')}:${get('minute')}:${get('second')}`
}

function stableMetadata(pdf: PDFDocument, title: string) {
  pdf.setTitle(title)
  pdf.setAuthor('FornRoca')
  pdf.setCreator('FornRoca · Gestión documental')
  pdf.setProducer('FornRoca · Gestión documental')
  pdf.setCreationDate(new Date(0))
  pdf.setModificationDate(new Date(0))
}

export async function inspectCorporateTemplate(bytes: Uint8Array): Promise<string[]> {
  const pdf = await PDFDocument.load(bytes)
  if (pdf.getPageCount() !== 2) throw new Error('TEMPLATE_MUST_HAVE_TWO_PAGES')
  const fields = pdf.getForm().getFields().map((field) => field.getName())
  const missing = REQUIRED_FIELDS.filter((name) => !fields.includes(name))
  if (missing.length) throw new Error(`TEMPLATE_FIELDS_MISSING:${missing.join(',')}`)
  return fields
}

export async function personalizeCorporatePdf(input: TemplateInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(input.bytes)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const form = pdf.getForm()
  await inspectCorporateTemplate(input.bytes)

  for (const pageNumber of [1, 2]) {
    const name = form.getTextField(`trabajador_nombre_${pageNumber}`)
    name.setText(input.worker.full_name)
    name.setFontSize(input.worker.full_name.length > 42 ? 8 : 10)
    name.enableReadOnly()
    const dni = form.getTextField(`trabajador_dni_${pageNumber}`)
    dni.setText(input.worker.dni)
    dni.setFontSize(10)
    dni.enableReadOnly()
    const date = form.getTextField(`fecha_firma_${pageNumber}`)
    date.setText(input.signedAt ? madridDateTime(input.signedAt) : '')
    date.setFontSize(10)
    date.enableReadOnly()
  }
  form.updateFieldAppearances(font)
  stableMetadata(pdf, 'Documento corporativo FornRoca')
  return await pdf.save({ updateFieldAppearances: false })
}

export async function signCorporatePdf(
  docType: Exclude<DocumentType, 'medical'>,
  input: TemplateInput,
): Promise<Uint8Array> {
  if (!input.signedAt || !input.signaturePng) throw new Error('SIGNING_DATA_REQUIRED')
  const pdf = await PDFDocument.load(input.bytes)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const form = pdf.getForm()
  await inspectCorporateTemplate(input.bytes)

  for (const pageNumber of [1, 2]) {
    const name = form.getTextField(`trabajador_nombre_${pageNumber}`)
    name.setText(input.worker.full_name)
    name.setFontSize(input.worker.full_name.length > 42 ? 8 : 10)
    const dni = form.getTextField(`trabajador_dni_${pageNumber}`)
    dni.setText(input.worker.dni)
    dni.setFontSize(10)
    const date = form.getTextField(`fecha_firma_${pageNumber}`)
    date.setText(madridDateTime(input.signedAt))
    date.setFontSize(10)
  }
  form.updateFieldAppearances(font)
  form.flatten()

  const image = await pdf.embedPng(input.signaturePng)
  const boxes = docType === 'cameras'
    ? [{ x: 304, y: 124, width: 235, height: 24 }, { x: 304, y: 87, width: 235, height: 24 }]
    : [{ x: 304, y: 96, width: 235, height: 58 }, { x: 304, y: 96, width: 235, height: 58 }]
  pdf.getPages().forEach((page, index) => drawContainedImage(page, image, boxes[index]))
  stableMetadata(pdf, docType === 'cameras'
    ? 'Comunicación de videovigilancia · FornRoca'
    : 'Pacto de prestación de servicios multicentro · FornRoca')
  return await pdf.save()
}

function drawContainedImage(
  page: PDFPage,
  image: PDFImage,
  box: { x: number; y: number; width: number; height: number },
) {
  const dimensions = image.size()
  const scale = Math.min(box.width / dimensions.width, box.height / dimensions.height)
  const width = dimensions.width * scale
  const height = dimensions.height * scale
  page.drawImage(image, {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  })
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    lines.push(line)
  }
  return lines
}

interface MedicalCopy {
  title: string
  paragraphs: string[]
  yes: string
  no: string
  annualNote: string
  workerLabel: string
  exerciseLabel: string
  dateLabel: string
  companySignature: string
  workerSignature: string
  previewNote: string
}

const MEDICAL_ES: MedicalCopy = {
  title: 'Declaración anual de aceptación o renuncia al reconocimiento médico laboral',
  paragraphs: [
    'De conformidad con lo dispuesto en el artículo 22 de la Ley 31/1995, de 8 de noviembre, de Prevención de Riesgos Laborales, FornRoca informa a la persona trabajadora de que pone a su disposición la posibilidad de realizar la vigilancia periódica de su estado de salud, mediante el reconocimiento médico laboral correspondiente, a través del servicio de prevención competente o entidad sanitaria legalmente habilitada.',
    'La persona trabajadora declara haber sido informada del ofrecimiento, de su finalidad preventiva y del carácter generalmente voluntario de la vigilancia de la salud, sin perjuicio de los supuestos de obligatoriedad legalmente establecidos.',
    'Mediante la selección de una de las opciones siguientes y su firma electrónica, la persona trabajadora deja constancia expresa de su decisión para el ejercicio indicado.',
    'La decisión de no realizar el reconocimiento médico podrá ser revocada posteriormente, sin perjuicio de las obligaciones legales de las partes y de los supuestos en los que la vigilancia de la salud resulte obligatoria.',
  ],
  yes: 'SÍ. Acepto realizar el reconocimiento médico laboral correspondiente al ejercicio indicado.',
  no: 'NO. No deseo realizar el reconocimiento médico laboral correspondiente al ejercicio indicado, sin perjuicio de los supuestos legalmente obligatorios.',
  annualNote: 'La periodicidad anual de esta declaración es una política organizativa de FornRoca y no una obligación legal universal de realizar un reconocimiento médico cada año.',
  workerLabel: 'Persona trabajadora', exerciseLabel: 'Ejercicio', dateLabel: 'Fecha y hora de firma',
  companySignature: 'Firma de la empresa', workerSignature: 'Firma de la persona trabajadora',
  previewNote: 'La firma se añadirá al confirmar',
}

const MEDICAL_CA: MedicalCopy = {
  title: 'Declaració anual d’acceptació o renúncia al reconeixement mèdic laboral',
  paragraphs: [
    'De conformitat amb el que disposa l’article 22 de la Llei 31/1995, de 8 de novembre, de prevenció de riscos laborals, FornRoca informa la persona treballadora que posa a la seva disposició la possibilitat de dur a terme la vigilància periòdica del seu estat de salut, mitjançant el reconeixement mèdic laboral corresponent, a través del servei de prevenció competent o de l’entitat sanitària legalment habilitada.',
    'La persona treballadora declara haver estat informada de l’oferiment, de la seva finalitat preventiva i del caràcter generalment voluntari de la vigilància de la salut, sens perjudici dels supòsits d’obligatorietat legalment establerts.',
    'Mitjançant la selecció d’una de les opcions següents i la seva signatura electrònica, la persona treballadora deixa constància expressa de la seva decisió per a l’exercici indicat.',
    'La decisió de no dur a terme el reconeixement mèdic podrà ser revocada posteriorment, sens perjudici de les obligacions legals de les parts i dels supòsits en què la vigilància de la salut sigui obligatòria.',
  ],
  yes: 'SÍ. Accepto dur a terme el reconeixement mèdic laboral corresponent a l’exercici indicat.',
  no: 'NO. No desitjo dur a terme el reconeixement mèdic laboral corresponent a l’exercici indicat, sens perjudici dels supòsits legalment obligatoris.',
  annualNote: 'La periodicitat anual d’aquesta declaració és una política organitzativa de FornRoca i no una obligació legal universal de fer un reconeixement mèdic cada any.',
  workerLabel: 'Persona treballadora', exerciseLabel: 'Exercici', dateLabel: 'Data i hora de signatura',
  companySignature: 'Signatura de l’empresa', workerSignature: 'Signatura de la persona treballadora',
  previewNote: 'La signatura s’afegirà en confirmar',
}

interface MedicalInput {
  worker: WorkerIdentity
  corporate: CorporateIdentity
  exerciseYear: number
  choice: MedicalChoice
  templateVersion: number
  logoPng: Uint8Array
  corporateSignaturePng: Uint8Array
  signedAt?: Date
  signaturePng?: Uint8Array
  legallyMandatory: boolean
}

function drawMedicalPage(
  pdf: PDFDocument,
  copy: MedicalCopy,
  input: MedicalInput,
  regular: PDFFont,
  bold: PDFFont,
  logo: Awaited<ReturnType<PDFDocument['embedPng']>>,
  corporateSignature: Awaited<ReturnType<PDFDocument['embedPng']>>,
  workerSignature: Awaited<ReturnType<PDFDocument['embedPng']>> | null,
  pageIndex: number,
) {
  const page = pdf.addPage([595.2756, 841.8898])
  const width = page.getWidth()
  const margin = 46
  const contentWidth = width - margin * 2
  drawContainedImage(page, logo, { x: margin, y: 755, width: 180, height: 55 })
  page.drawLine({ start: { x: margin, y: 744 }, end: { x: width - margin, y: 744 }, thickness: 1.2, color: rgb(0.76, 0.60, 0.45) })
  page.drawText('FORNROCA · DOCUMENTO PRIVADO / DOCUMENT PRIVAT', { x: margin, y: 720, size: 8.5, font: bold, color: rgb(0.33, 0.33, 0.33) })

  let y = 690
  for (const line of wrapLines(copy.title, bold, 18, contentWidth)) {
    page.drawText(line, { x: margin, y, size: 18, font: bold, color: rgb(0.12, 0.12, 0.12) })
    y -= 23
  }
  y -= 5
  const corporateLine = `${input.corporate.company_name} · ${input.corporate.representative_name} · NIF ${input.corporate.tax_id}`
  page.drawText(corporateLine, { x: margin, y, size: 9.5, font: regular })
  y -= 15
  page.drawText(input.corporate.address, { x: margin, y, size: 9.5, font: regular })
  y -= 26
  page.drawText(`${copy.workerLabel}: ${input.worker.full_name}`, { x: margin, y, size: 10.5, font: bold })
  y -= 17
  page.drawText(`DNI/NIE: ${input.worker.dni}    ·    ${copy.exerciseLabel}: ${input.exerciseYear}`, { x: margin, y, size: 10.5, font: regular })
  if (input.legallyMandatory) {
    y -= 17
    page.drawText(pageIndex === 0 ? 'Vigilancia obligatoria: gestión por personal autorizado.' : 'Vigilància obligatòria: gestió per personal autoritzat.', { x: margin, y, size: 9, font: bold })
  }
  y -= 26

  for (const paragraph of copy.paragraphs) {
    const lines = wrapLines(paragraph, regular, 9.6, contentWidth)
    for (const line of lines) {
      page.drawText(line, { x: margin, y, size: 9.6, font: regular, lineHeight: 13 })
      y -= 13
    }
    y -= 10
  }
  y -= 2
  for (const [selected, text] of [[input.choice === 'accept', copy.yes], [input.choice === 'decline', copy.no]] as const) {
    page.drawRectangle({ x: margin, y: y - 1, width: 11, height: 11, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 1 })
    if (selected) {
      page.drawLine({ start: { x: margin + 2, y: y + 1 }, end: { x: margin + 9, y: y + 8 }, thickness: 1.5 })
      page.drawLine({ start: { x: margin + 2, y: y + 8 }, end: { x: margin + 9, y: y + 1 }, thickness: 1.5 })
    }
    const lines = wrapLines(text, bold, 9.6, contentWidth - 23)
    let optionY = y + 7
    for (const line of lines) {
      page.drawText(line, { x: margin + 22, y: optionY, size: 9.6, font: bold })
      optionY -= 13
    }
    y = optionY - 10
  }
  y -= 2
  for (const line of wrapLines(copy.annualNote, regular, 8.8, contentWidth)) {
    page.drawText(line, { x: margin, y, size: 8.8, font: regular, color: rgb(0.35, 0.35, 0.35) })
    y -= 12
  }

  const signatureY = 108
  page.drawText(`${copy.dateLabel}: ${input.signedAt ? madridDateTime(input.signedAt) : ''}`, { x: margin, y: 184, size: 9.5, font: regular })
  page.drawText(copy.companySignature, { x: margin, y: 158, size: 10, font: bold })
  page.drawText(copy.workerSignature, { x: 302, y: 158, size: 10, font: bold })
  drawContainedImage(page, corporateSignature, { x: margin, y: signatureY, width: 210, height: 42 })
  if (workerSignature) {
    drawContainedImage(page, workerSignature, { x: 302, y: signatureY, width: 235, height: 48 })
  } else {
    page.drawText(copy.previewNote, { x: 302, y: 125, size: 8.5, font: regular, color: rgb(0.45, 0.45, 0.45) })
  }
  page.drawLine({ start: { x: margin, y: 65 }, end: { x: width - margin, y: 65 }, thickness: 0.6, color: rgb(0.76, 0.60, 0.45) })
  page.drawText(`FORNROCA · FR-SALUT-01 · v${input.templateVersion}`, { x: margin, y: 42, size: 8, font: regular, color: rgb(0.4, 0.4, 0.4) })
  page.drawText(`${pageIndex + 1} / 2`, { x: width - margin - 25, y: 42, size: 8, font: regular, color: rgb(0.4, 0.4, 0.4) })
}

export async function generateMedicalPdf(input: MedicalInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const logo = await pdf.embedPng(input.logoPng)
  const corporateSignature = await pdf.embedPng(input.corporateSignaturePng)
  const workerSignature = input.signaturePng ? await pdf.embedPng(input.signaturePng) : null
  drawMedicalPage(pdf, MEDICAL_ES, input, regular, bold, logo, corporateSignature, workerSignature, 0)
  drawMedicalPage(pdf, MEDICAL_CA, input, regular, bold, logo, corporateSignature, workerSignature, 1)
  stableMetadata(pdf, `Declaración anual reconocimiento médico ${input.exerciseYear} · FornRoca`)
  return await pdf.save()
}
