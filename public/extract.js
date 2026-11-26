const reject = message => { throw new Error(message); };
const maxCharacters = 180_000;
const maxXml = 8 * 1024 * 1024;

async function unzipDocument(bytes) {
  const view = new DataView(bytes);
  const u16 = offset => view.getUint16(offset, true);
  const u32 = offset => view.getUint32(offset, true);
  let end = bytes.byteLength - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.byteLength)) end--;
  if (end < minimum) reject('This DOCX could not be read.');
  let entry = u32(end + 16);
  const decoder = new TextDecoder();
  for (let i = 0; i < u16(end + 10); i++) {
    if (entry + 46 > end || u32(entry) !== 0x02014b50) break;
    const length = u16(entry + 28);
    const name = decoder.decode(bytes.slice(entry + 46, entry + 46 + length));
    if (name !== 'word/document.xml') {
      entry += 46 + length + u16(entry + 30) + u16(entry + 32);
      continue;
    }
    const original = u32(entry + 24);
    if (original > maxXml) reject('This document is too large to extract automatically.');
    const method = u16(entry + 10);
    const local = u32(entry + 42);
    if (local + 30 > entry || u32(local) !== 0x04034b50) break;
    const offset = local + 30 + u16(local + 26) + u16(local + 28);
    const size = u32(entry + 20);
    if (offset + size > entry) break;
    const section = bytes.slice(offset,offset + size);
    if (method === 0 && size <= maxXml) return decoder.decode(section);
    if (method !== 8) break;
    const stream = new Blob([section]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    let total = 0;
    let xml = '';
    while (true) {
      const {done,value} = await reader.read();
      if (done) return xml + decoder.decode();
      total += value.byteLength;
      if (total > maxXml) { await reader.cancel(); reject('This document is too large to extract automatically.'); }
      xml += decoder.decode(value, {stream:true});
    }
  }
  reject('This DOCX could not be read.');
}

async function docxText(file) {
  const xml = await unzipDocument(await file.arrayBuffer());
  const document = new DOMParser().parseFromString(xml,'application/xml');
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paragraphs = Array.from(document.getElementsByTagNameNS(ns,'p'));
  return paragraphs.map(paragraph => {
    const walker = document.createTreeWalker(paragraph,NodeFilter.SHOW_ELEMENT);
    let raw = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.namespaceURI !== ns || node.parentElement?.closest('del')) continue;
      if (node.localName === 't') raw += node.textContent;
      if (node.localName === 'tab') raw += '\t';
      if (node.localName === 'br') raw += '\n';
    }
    return raw;
  }).join('\n');
}

async function pdfText(file) {
  const lib = await import('/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = lib.getDocument({data:new Uint8Array(await file.arrayBuffer()), useSystemFonts:true, isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 400) reject('Paste an excerpt for PDFs longer than 400 pages.');
    const pages = [];
    let length = 0;
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const text = content.items.map(item => item.str ? item.str + (item.hasEOL ? '\n' : ' ') : (item.hasEOL ? '\n' : '')).join('').trim();
      length += text.length + 2;
      if (length > maxCharacters) reject('Paste an excerpt for documents over 180,000 characters.');
      pages.push(text);
      page.cleanup();
    }
    return pages.join('\n\n');
  } finally { await task.destroy(); }
}

export async function extractText(file) {
  if (!file.size || file.size > 15 * 1024 * 1024) reject('Choose a file up to 15 MB.');
  const extension = file.name.split('.').at(-1).toLowerCase();
  const text = extension === 'docx' ? await docxText(file) : extension === 'pdf' ? await pdfText(file)
    : ['txt','md'].includes(extension) ? await file.text() : reject('Choose a PDF, DOCX, TXT, or Markdown file.');
  if (!text.trim()) reject('No selectable text found. Paste the document text or an excerpt.');
  if (text.length > maxCharacters) reject('Paste an excerpt for documents over 180,000 characters.');
  return text.trim();
}
