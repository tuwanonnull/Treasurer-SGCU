// Local-only reader: no uploaded file or external workbook link is fetched.
export const COLUMNS=['B','C','D','E','F','G','H','I','J','K','L','M','N','O'];
export const LABELS=['รหัสโครงการ','ชื่อโครงการ','ไฟล์โครงการ','ผู้รับผิดชอบโครงการ','ฝ่ายที่รับผิดชอบโครงการ','ช่องคั่น','สถานะการอนุมัติ','สมัยประชุมสภา','สมัยที่','ครั้งที่','วันที่อนุมัติ','วันปฏิบัติงานสุดท้าย','แหล่งงบประมาณ','งบอนุมัติ'];
const check=(ok,message)=>{if(!ok)throw Error(message);};
export function parseCSV(text){
 text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],value='',quoted=false,closed=false;
 const cell=()=>{row.push(value);value='';closed=false;};
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=ch;continue;}
  if(ch===','||ch==='\n'||ch==='\r'){cell();if(ch!==','){if(ch==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[];}continue;}
  check(!closed,'CSV มีข้อความหลังเครื่องหมายปิดคำพูด');
  if(ch==='"'){check(value==='','CSV มีเครื่องหมายคำพูดไม่ถูกต้อง');quoted=true;}else value+=ch;
 }
 check(!quoted,'CSV ปิดเครื่องหมายคำพูดไม่ครบ');
 if(value||closed||row.length){cell();rows.push(row);}return rows;
}
export function importDate(value,date1904=false){
 const v=String(value).trim();if(!v)return '';
 if(/^\d+(?:\.0+)?$/.test(v)){
  const n=Number(v);check(n>0&&n<110000&&Number.isInteger(n)&&!(n===60&&!date1904),'วันที่ Excel ไม่ถูกต้อง');
  const base=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,31);
  return new Date(base+(n-(!date1904&&n>60?1:0))*86400000).toISOString().slice(0,10);
 }
 const iso=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),thai=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 check(iso||thai,'ใช้วันที่ YYYY-MM-DD หรือ วัน/เดือน/ปี 4 หลัก');
 let [year,month,day]=iso?iso.slice(1).map(Number):[Number(thai[3]),Number(thai[2]),Number(thai[1])];if(year>=2400)year-=543;
 const result=`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
 check(year>=1900&&year<=2200&&Number.isFinite(Date.parse(result+'T00:00:00Z'))&&new Date(result+'T00:00:00Z').toISOString().slice(0,10)===result,'วันที่ไม่มีอยู่จริง');return result;
}
function findHeader(grid){
 let start=-1,offset=-1;
 headers: for(let r=0;r<Math.min(grid.length,50);r++)for(let c=0;c<Math.min((grid[r]||[]).length,2);c++){
  const b=String(grid[r][c]??'').trim(),next=String(grid[r][c+1]??'').trim();
  if((b==='B'&&next==='C')||(b==='รหัสโครงการ'&&next==='ชื่อโครงการ')){start=r;offset=c;break headers;}
 }
 return {start,offset};
}
export function extractImportRows(grid,{date1904=false}={}){
 // Accept a full sheet (A onward) or a B–O-only export. Locate B/C by headers.
 const {start,offset}=findHeader(grid);
 check(start>=0,'ไม่พบหัวตาราง รหัสโครงการ/ชื่อโครงการ หรือ B/C กรุณาใช้ไฟล์ตัวอย่าง');
 check(grid[start].length>=offset+14,'หัวตารางต้องมีครบ B–O รวมช่องคั่น G');
 const aliases=[['รหัสโครงการ'],['ชื่อโครงการ'],['ไฟล์โครงการ','ไฟล์โครงการและเอกสารประกอบ'],['ผู้รับผิดชอบโครงการ'],['ฝ่ายที่รับผิดชอบโครงการ'],['','ช่องคั่น','—'],['สถานะการอนุมัติ','สถานะการอนุมัติโครงการและงบประมาณ'],['สมัยประชุมสภา','ผ่านที่ประชุมสภาสมัย'],['สมัยที่','ที่'],['ครั้งที่'],['วันที่อนุมัติ','วันที่อนุมัติโครงการ'],['วันปฏิบัติงานสุดท้าย','วันที่ปฏิบัติงานวันสุดท้าย'],['แหล่งงบประมาณ','แหล่งงบประมาณ (กองทุน)'],['งบอนุมัติ','งบประมาณที่ได้รับอนุมัติ(100%)']];
 const compact=v=>String(v??'').replace(/\s/g,'');
 COLUMNS.forEach((col,i)=>check([col,...aliases[i]].some(v=>compact(v)===compact(grid[start][offset+i])),`หัวคอลัมน์ ${col} ไม่ตรง กรุณาใช้ไฟล์ตัวอย่างและเรียง B–O รวมช่องคั่น G`));
 const rows=[],errors=[];
 for(let r=start+1;r<grid.length;r++){
  const cells=COLUMNS.map((_,i)=>String(grid[r][offset+i]??'').trim());if(cells.every(v=>!v))continue;
  check(rows.length<100,'ไฟล์มีมากกว่า 100 รายการ กรุณาแบ่งไฟล์ครั้งละไม่เกิน 100 รายการ');
  const fields={};
  COLUMNS.forEach((col,i)=>{
   const value=cells[i];if(col==='G'){if(value)errors.push({rowNumber:r+1,column:col,message:'G ต้องเป็นช่องคั่นว่าง ตรวจสอบลำดับคอลัมน์'});return;}
   try{fields[col]=['L','M'].includes(col)?importDate(value,date1904):col==='O'&&/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(value)?value.replaceAll(',',''):value;}
   catch(error){fields[col]=value;errors.push({rowNumber:r+1,column:col,message:error.message});}
  });rows.push({rowNumber:r+1,fields});
 }
 check(rows.length,'ไม่พบข้อมูลโครงการใต้หัวตาราง');return {rows,errors};
}
function xml(text){check(!/<!DOCTYPE|<!ENTITY/i.test(text),'ไฟล์ XML ไม่รองรับ');const doc=new DOMParser().parseFromString(text,'application/xml');check(!doc.getElementsByTagName('parsererror').length,'ข้อมูล Excel เสียหาย');return doc;}
const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
const texts=node=>tags(node,'t').map(n=>n.textContent).join('');
async function zipFiles(buffer){
 const bytes=new Uint8Array(buffer),view=new DataView(buffer);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
 check(end>=0,'ไฟล์ XLSX ไม่ถูกต้องหรือถูกเข้ารหัส');
 check(view.getUint16(end+4,true)===0&&view.getUint16(end+6,true)===0,'ไม่รองรับ ZIP แบ่งส่วน');
 const count=view.getUint16(end+10,true);let p=view.getUint32(end+16,true),total=0;
 check(count<5000,'ไฟล์มีส่วนประกอบมากเกินไป');const entries=new Map();
 for(let i=0;i<count;i++){
  check(p+46<=bytes.length&&view.getUint32(p,true)===0x02014b50,'โครงสร้าง XLSX ไม่ถูกต้อง');
  const flags=view.getUint16(p+8,true),method=view.getUint16(p+10,true),size=view.getUint32(p+20,true),length=view.getUint32(p+24,true),nameLength=view.getUint16(p+28,true),extra=view.getUint16(p+30,true),comment=view.getUint16(p+32,true),local=view.getUint32(p+42,true);
  total+=length;check(total<=32*1024*1024&&!(flags&1),'ไฟล์ขยายเกิน 32 MiB หรือมีรหัสผ่าน');
  const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nameLength));
  check(!entries.has(name),'ชื่อส่วนประกอบใน Excel ซ้ำ');entries.set(name,{method,size,length,local});p+=46+nameLength+extra+comment;
 }
 return async name=>{
  const e=entries.get(name);if(!e)return null;
  check(e.local+30<=bytes.length&&view.getUint32(e.local,true)===0x04034b50,'ข้อมูล XLSX เสียหาย');
  const start=e.local+30+view.getUint16(e.local+26,true)+view.getUint16(e.local+28,true);check(start+e.size<=bytes.length,'ข้อมูล XLSX ไม่ครบ');
  let data=bytes.subarray(start,start+e.size);
  if(e.method===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let size=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;check(size<=e.length&&size<=32*1024*1024,'ไฟล์ขยายเกินขนาดที่รองรับ');chunks.push(value);}}catch(error){await reader.cancel();throw error;}
   data=new Uint8Array(size);let offset=0;for(const part of chunks){data.set(part,offset);offset+=part.length;}
  }else check(e.method===0,'รูปแบบบีบอัด Excel ไม่รองรับ');
  check(data.length===e.length,'ขนาดข้อมูล Excel ไม่ตรง');return new TextDecoder('utf-8',{fatal:true}).decode(data);
 };
}
export async function readImportFile(file){
 check(file&&file.size<=8*1024*1024,'เลือกไฟล์ขนาดไม่เกิน 8 MiB');
 if(/\.csv$/i.test(file.name)){
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('กรุณาบันทึก CSV เป็น UTF-8 เพื่ออ่านภาษาไทย');}
  return {sheets:[{name:file.name,read:async()=>({grid:parseCSV(text),date1904:false,formulaCount:0})}]};
 }
 check(/\.xlsx$/i.test(file.name),'รองรับ .xlsx และ .csv เท่านั้น');
 const read=await zipFiles(await file.arrayBuffer()),workbook=await read('xl/workbook.xml'),relationships=await read('xl/_rels/workbook.xml.rels');check(workbook&&relationships,'ไม่พบ workbook ในไฟล์ XLSX');
 const doc=xml(workbook),rels=tags(xml(relationships),'Relationship');
 const shared=await read('xl/sharedStrings.xml'),strings=shared?tags(xml(shared),'si').map(texts):[];
 const date1904=['1','true'].includes(tags(doc,'workbookPr')[0]?.getAttribute('date1904'));
 const sheets=tags(doc,'sheet').map(sheet=>({name:sheet.getAttribute('name'),read:async()=>{
  const rel=rels.find(r=>r.getAttribute('Id')===sheet.getAttribute('r:id'));check(rel&&rel.getAttribute('TargetMode')!=='External','ไม่รองรับชีตจากลิงก์ภายนอก');
  const target=rel.getAttribute('Target'),path=new URL(target,'https://local.invalid/xl/workbook.xml').pathname.slice(1);
  const content=await read(path);check(content,'ไม่พบข้อมูลชีต');const sheetDoc=xml(content),grid=[];let formulaCount=0;
  for(const row of tags(sheetDoc,'row')){
   const index=Number(row.getAttribute('r'))-1;check(Number.isInteger(index)&&index>=0&&index<20000,'ชีตมีแถวมากเกินไป กรุณาใช้ไฟล์ครั้งละ 100 รายการ');const values=[];
   for(const cell of tags(row,'c')){
    const ref=cell.getAttribute('r')||'',match=ref.match(/^([A-Z]+)\d+$/);check(match,'ตำแหน่งเซลล์ไม่ถูกต้อง');let col=0;for(const ch of match[1])col=col*26+ch.charCodeAt(0)-64;if(col>15)continue;
    const type=cell.getAttribute('t'),v=tags(cell,'v')[0]?.textContent??'';
    if(tags(cell,'f').length){formulaCount++;check(v!=='','พบสูตรที่ยังไม่มีผลลัพธ์ กรุณาเปิดและบันทึกไฟล์ใน Excel ก่อน');}
    check(type!=='e','พบเซลล์ข้อผิดพลาดใน Excel กรุณาแก้ก่อนนำเข้า');
    if(type==='s')check(/^\d+$/.test(v)&&Number(v)<strings.length,'ข้อความอ้างอิง Excel ไม่ครบ');
    values[col-1]=type==='s'?strings[Number(v)]:type==='inlineStr'?texts(cell):type==='d'?v.replace(/T00:00:00(?:\.000)?Z?$/,''):v;
   }grid[index]=values;
  }
  // Hyperlink labels are not URLs; use the stored target without opening it.
  const links=tags(sheetDoc,'hyperlink');
  if(links.length){const slash=path.lastIndexOf('/'),relsText=await read(path.slice(0,slash+1)+'_rels/'+path.slice(slash+1)+'.rels'),sheetRels=relsText?tags(xml(relsText),'Relationship'):[];
   const {offset,start}=findHeader(grid);
   for(const link of links){const ref=link.getAttribute('ref')?.match(/^([A-Z]+)(\d+)$/),rel=sheetRels.find(r=>r.getAttribute('Id')===link.getAttribute('r:id'));if(!ref||!rel)continue;let col=0;for(const ch of ref[1])col=col*26+ch.charCodeAt(0)-64;const row=Number(ref[2])-1;if(grid[row]&&start>=0&&row>start&&col===offset+3)grid[row][col-1]=rel.getAttribute('Target');}
  }
  return {grid:Array.from({length:grid.length},(_,i)=>grid[i]||[]),date1904,formulaCount};
 }}));check(sheets.length,'ไม่มีชีตในไฟล์');return {sheets};
}
