const encoder = new TextEncoder();
const word = (view, pos, value) => view.setUint16(pos, value, true);
const long = (view, pos, value) => view.setUint32(pos, value, true);
const crcTable = Array.from({length: 256}, (_, byte) => {
  for (let i = 0; i < 8; i++) byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0);
  return byte;
});

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  let centralSize = 0;
  for (const [path, value] of Object.entries(files)) {
    const name = encoder.encode(path);
    const bytes = encoder.encode(value);
    let crc = -1;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    crc ^= -1;
    const local = new DataView(new ArrayBuffer(30));
    long(local, 0, 0x04034b50);
    word(local, 4, 20);
    long(local, 14, crc);
    long(local, 18, bytes.length);
    long(local, 22, bytes.length);
    word(local, 26, name.length);
    parts.push(local.buffer, name, bytes);
    const header = new DataView(new ArrayBuffer(46));
    long(header, 0, 0x02014b50);
    word(header, 4, 20);
    word(header, 6, 20);
    long(header, 16, crc);
    long(header, 20, bytes.length);
    long(header, 24, bytes.length);
    word(header, 28, name.length);
    long(header, 42, offset);
    central.push(header.buffer, name);
    offset += 30 + name.length + bytes.length;
    centralSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  long(end, 0, 0x06054b50);
  word(end, 8, central.length / 2);
  word(end, 10, central.length / 2);
  long(end, 12, centralSize);
  long(end, 16, offset);
  return new Blob([...parts, ...central, end.buffer], {
    type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

export function makeDocx(text) {
  const escaped = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/gu, '')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const paragraphs = escaped.split(/\r?\n/).map(line =>
    '<w:p><w:r><w:t xml:space="preserve">' + line.replaceAll('\t','</w:t><w:tab/><w:t xml:space="preserve">') + '</w:t></w:r></w:p>'
  ).join('');
  return zip({
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraphs + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'
  });
}
