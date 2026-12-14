import { calculateShift, formatDate, formatDecimalHours, sortRecords } from './core.js';

function xmlEscape(value) {
  return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}
function ascii(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-').replace(/•/g,'-').replace(/[^\x20-\x7E]/g,'?');
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function reportRows(records) {
  return sortRecords(records,'asc').map(record => {
    const shift = calculateShift(record);
    return {
      date: record.date,
      type: record.type === 'rest' ? 'Descanso' : record.status === 'active' ? 'En curso' : 'Trabajo',
      entry: record.entry || '',
      exit: record.exit ? `${record.exit}${record.exitDate && record.exitDate !== record.date ? ' (+1 dia)' : ''}` : '',
      breakMinutes: shift.breakMinutes,
      totalMinutes: shift.totalMinutes,
      netMinutes: shift.netMinutes,
      notes: record.notes || ''
    };
  });
}
export function exportExcel(records, from, to) {
  const rows = reportRows(records);
  const header = ['Fecha','Tipo','Entrada','Salida','Descanso (min)','Horas totales','Horas netas','Observaciones'];
  const data = [header, ...rows.map(row => [formatDate(row.date),row.type,row.entry,row.exit,row.breakMinutes,Number(formatDecimalHours(row.totalMinutes)),Number(formatDecimalHours(row.netMinutes)),row.notes])];
  const totalNet = rows.reduce((sum,row)=>sum+row.netMinutes,0);
  const totalGross = rows.reduce((sum,row)=>sum+row.totalMinutes,0);
  const totalBreak = rows.reduce((sum,row)=>sum+row.breakMinutes,0);
  data.push(['','','','',totalBreak,Number(formatDecimalHours(totalGross)),Number(formatDecimalHours(totalNet)),'TOTALES']);
  const colWidths = [16,14,12,18,18,16,16,42];
  const cols = colWidths.map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('');
  const sheetRows = data.map((row,r) => {
    const cells = row.map((value,c) => {
      const ref = `${columnName(c+1)}${r+1}`;
      if (typeof value === 'number') return `<c r="${ref}" s="${r===0?1:2}" t="n"><v>${value}</v></c>`;
      return `<c r="${ref}" s="${r===0?1:0}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
    }).join('');
    return `<row r="${r+1}">${cells}</row>`;
  }).join('');
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:H${Math.max(1,rows.length+1)}"/></worksheet>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="EVA Control" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123B66"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>`;
  const zip = makeZip([
    ['[Content_Types].xml',contentTypes],['_rels/.rels',rels],['xl/workbook.xml',workbook],
    ['xl/_rels/workbook.xml.rels',workbookRels],['xl/worksheets/sheet1.xml',sheet],['xl/styles.xml',styles]
  ]);
  const period = `${from || 'inicio'}_${to || 'hoy'}`;
  downloadBlob(new Blob([zip],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`EVA_CONTROL_${period}.xlsx`);
}
function columnName(number) {
  let name='';
  while(number>0){ const rem=(number-1)%26; name=String.fromCharCode(65+rem)+name; number=Math.floor((number-1)/26); }
  return name;
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1); table[n]=c>>>0; }
  return table;
})();
function crc32(bytes) {
  let crc=0xFFFFFFFF;
  for(const byte of bytes) crc=CRC_TABLE[(crc^byte)&0xFF]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}
function makeZip(entries) {
  const encoder = new TextEncoder();
  const locals=[]; const centrals=[]; let offset=0;
  for(const [name,content] of entries){
    const nameBytes=encoder.encode(name), data=encoder.encode(content), crc=crc32(data);
    const local=new Uint8Array(30+nameBytes.length+data.length); const lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true); lv.setUint16(6,0,true); lv.setUint16(8,0,true);
    lv.setUint16(10,0,true); lv.setUint16(12,0,true); lv.setUint32(14,crc,true); lv.setUint32(18,data.length,true); lv.setUint32(22,data.length,true);
    lv.setUint16(26,nameBytes.length,true); lv.setUint16(28,0,true); local.set(nameBytes,30); local.set(data,30+nameBytes.length);
    locals.push(local);
    const central=new Uint8Array(46+nameBytes.length); const cv=new DataView(central.buffer);
    cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true); cv.setUint16(8,0,true); cv.setUint16(10,0,true);
    cv.setUint16(12,0,true); cv.setUint16(14,0,true); cv.setUint32(16,crc,true); cv.setUint32(20,data.length,true); cv.setUint32(24,data.length,true);
    cv.setUint16(28,nameBytes.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true); cv.setUint16(34,0,true); cv.setUint16(36,0,true); cv.setUint32(38,0,true); cv.setUint32(42,offset,true);
    central.set(nameBytes,46); centrals.push(central); offset+=local.length;
  }
  const centralSize=centrals.reduce((sum,item)=>sum+item.length,0);
  const end=new Uint8Array(22); const ev=new DataView(end.buffer);
  ev.setUint32(0,0x06054b50,true); ev.setUint16(4,0,true); ev.setUint16(6,0,true); ev.setUint16(8,entries.length,true); ev.setUint16(10,entries.length,true);
  ev.setUint32(12,centralSize,true); ev.setUint32(16,offset,true); ev.setUint16(20,0,true);
  const output=new Uint8Array(offset+centralSize+22); let cursor=0;
  for(const item of locals){output.set(item,cursor);cursor+=item.length;}
  for(const item of centrals){output.set(item,cursor);cursor+=item.length;}
  output.set(end,cursor); return output;
}
export function exportPdf(records, from, to) {
  const rows=reportRows(records);
  const total=rows.reduce((sum,row)=>sum+row.netMinutes,0);
  const gross=rows.reduce((sum,row)=>sum+row.totalMinutes,0);
  const breaks=rows.reduce((sum,row)=>sum+row.breakMinutes,0);
  const pages=[]; let pageRows=[];
  for(const row of rows){ pageRows.push(row); if(pageRows.length===18){pages.push(pageRows);pageRows=[];} }
  if(pageRows.length || !pages.length) pages.push(pageRows);
  const objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  const kids=[];
  pages.forEach((pageRows,index)=>{
    const pageObj=4+index*2, contentObj=pageObj+1; kids.push(`${pageObj} 0 R`);
    const stream=makePdfPage(pageRows,index+1,pages.length,from,to,total,gross,breaks);
    objects[pageObj]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObj} 0 R >>`;
    objects[contentObj]=`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objects[2]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  let pdf='%PDF-1.4\n%EVA CONTROL\n'; const offsets=[0];
  for(let i=1;i<objects.length;i++){ offsets[i]=new TextEncoder().encode(pdf).length; pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`; }
  const xrefOffset=new TextEncoder().encode(pdf).length;
  pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++) pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  downloadBlob(new Blob([new TextEncoder().encode(pdf)],{type:'application/pdf'}),`EVA_CONTROL_${from||'inicio'}_${to||'hoy'}.pdf`);
}
function pdfText(text,x,y,size=8,bold=false) {
  const safe=ascii(text).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  return `BT /F1 ${size} Tf ${x} ${y} Td (${safe}) Tj ET\n`;
}
function makePdfPage(rows,page,totalPages,from,to,totalNet,totalGross,totalBreak) {
  let s='';
  s+='0.04 0.10 0.18 rg 0 0 842 595 re f\n';
  s+='0.08 0.23 0.39 rg 28 525 786 48 re f\n';
  s+=`1 1 1 rg\n${pdfText('EVA CONTROL - INFORME DE JORNADAS',42,551,16,true)}`;
  s+=`0.72 0.82 0.93 rg\n${pdfText(`Periodo: ${from||'Todos'} a ${to||'Hoy'}   |   Pagina ${page}/${totalPages}`,42,535,8)}`;
  const x=[34,128,218,290,385,485,585,685];
  const headers=['Fecha','Tipo','Entrada','Salida','Descanso','Total h','Neto h','Observaciones'];
  s+='0.10 0.31 0.52 rg 28 492 786 23 re f\n';
  headers.forEach((h,i)=>{s+='1 1 1 rg\n';s+=pdfText(h,x[i],500,8,true);});
  let y=478;
  rows.forEach((row,i)=>{
    if(i%2===0) s+='0.07 0.15 0.25 rg 28 '+(y-5)+' 786 23 re f\n';
    s+='0.88 0.93 0.98 rg\n';
    const values=[formatDate(row.date,{day:'2-digit',month:'2-digit',year:'2-digit'}),row.type,row.entry||'-',row.exit||'-',row.breakMinutes?`${row.breakMinutes} min`:'-',formatDecimalHours(row.totalMinutes),formatDecimalHours(row.netMinutes),row.notes];
    values.forEach((value,j)=>s+=pdfText(String(value).slice(0,j===7?27:15),x[j],y,7));
    y-=23;
  });
  s+='0.13 0.47 0.82 rg 28 35 786 1 re f\n';
  s+='0.85 0.91 0.98 rg\n';
  s+=pdfText(`Total: ${Math.floor(totalGross/60)} h ${totalGross%60} min | Descanso: ${Math.floor(totalBreak/60)} h ${totalBreak%60} min | Neto: ${Math.floor(totalNet/60)} h ${totalNet%60} min`,36,20,9,true);
  return s;
}
