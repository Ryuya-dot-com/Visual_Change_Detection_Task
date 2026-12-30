'use strict';

// Small, values-only XLSX files. Inline strings keep IDs and typed answers literal.
function workbook(sheets, date = new Date()) {
  const pack = typeof module === 'undefined' ? csvArchive : require('./archive.js').csvArchive;
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = [];
  const add = (name, content) => files.push({name, content});
  const xml = value => String(value)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '\ufffd')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll('\r', '&#13;');

  function column(n) {
    let label = '';
    while (n > 0) {
      label = String.fromCharCode(65 + (n - 1) % 26) + label;
      n = Math.floor((n - 1) / 26);
    }
    return label;
  }

  function cell(value, address) {
    if (value == null || value === '') return `<c r="${address}"/>`;
    if (Number.isFinite(value)) return `<c r="${address}"><v>${value}</v></c>`;
    return `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  }

  let types = '', links = '', tabs = '';
  Object.entries(sheets).forEach(([name, rows], index) => {
    const id = index + 1;
    const path = `worksheets/sheet${id}.xml`;
    types += `<Override PartName="/xl/${path}" ContentType="${mime}.worksheet+xml"/>`;
    links += `<Relationship Id="rId${id}" Type="${rel}/worksheet" Target="${path}"/>`;
    tabs += `<sheet name="${xml(name)}" sheetId="${id}" r:id="rId${id}"/>`;

    const count = Math.max(1, ...rows.map(row => row.length));
    const columns = Array.from({length: count}, (_, i) => {
      const width = Math.min(60, Math.max(10, ...rows.map(row => String(row[i] ?? '').length + 3)));
      return `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`;
    });
    const data = rows.map((row, i) => {
      const cells = row.map((value, j) => cell(value, column(j + 1) + (i + 1)));
      return `<row r="${i+1}">${cells.join('')}</row>`;
    });
    add('xl/' + path, `<worksheet xmlns="${main}">
      <dimension ref="A1:${column(count)}${Math.max(1, rows.length)}"/>
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${columns.join('')}</cols><sheetData>${data.join('')}</sheetData>
    </worksheet>`);
  });

  add('[Content_Types].xml', `<Types xmlns="${pkg}/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>${types}
  </Types>`);
  add('_rels/.rels', `<Relationships xmlns="${pkg}/relationships">
    <Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>
  </Relationships>`);
  add('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${pkg}/relationships">${links}</Relationships>`);
  add('xl/workbook.xml', `<workbook xmlns="${main}" xmlns:r="${rel}">
    <bookViews><workbookView/></bookViews><sheets>${tabs}</sheets>
  </workbook>`);
  const zip = pack(files, date);
  return zip.slice(0, zip.size, mime + '.sheet');
}

if (typeof module !== 'undefined') module.exports = {workbook};
