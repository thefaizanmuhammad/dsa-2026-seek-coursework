export async function extract(file: File) {
  if (file.size > 20000000) throw Error('Choose a file under 20 MB.')
  const ext = file.name.toLowerCase().split('.').pop()
  let text = ''
  if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdf.GlobalWorkerOptions.workerSrc = worker.default
    const task = pdf.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    })
    try {
      const doc = await task.promise
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n)
        const { items } = await page.getTextContent()
        text +=
          items
            .map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : ''))
            .join('') + '\n\n'
        page.cleanup()
        if (text.length > 2000000) break
      }
    } finally {
      await task.destroy()
    }
  } else if (ext === 'docx') {
    const { unzipSync, strFromU8 } = await import('fflate')
    const xml = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) =>
        f.name === 'word/document.xml' && f.originalSize < 16000000,
    })['word/document.xml']
    if (!xml)
      throw Error('Choose a readable .docx file with a smaller text section.')
    const str = strFromU8(xml)
    if (/<!DOCTYPE/i.test(str)) throw Error('Unsupported XML declaration.')
    const doc = new DOMParser().parseFromString(str, 'application/xml')
    text = Array.from(doc.getElementsByTagNameNS('*', 'p'), (p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'), (t) => t.textContent).join(
        '',
      ),
    ).join('\n')
  } else if (ext === 'txt' || ext === 'md') text = await file.text()
  else throw Error('Choose PDF, DOCX, TXT or Markdown.')
  if (!text.trim() || text.includes('\0'))
    throw Error('No readable text found. Scanned pages need OCR before import.')
  if (new TextEncoder().encode(text).length > 2000000)
    throw Error('Extracted text exceeds 2 MB.')
  return text.trim()
}
