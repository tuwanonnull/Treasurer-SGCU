import {COLUMNS,LABELS,readImportFile,extractImportRows} from './project-import-file.mjs';
const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
export function mountProjectImport(host,{api,onSaved}){
 let context=null,revision=0,working=false,workbook=null,review=null,sourceRows=null;
 const $=id=>host.querySelector(`[data-import="${id}"]`);
 const file=$('file'),sheet=$('sheet'),message=$('message'),output=$('preview'),save=$('save'),reason=$('reason'),fieldset=$('controls');
 const clear=()=>{review=null;sourceRows=null;save.hidden=true;output.replaceChildren();};
 const run=async task=>{
  if(working||!context)return;working=true;fieldset.disabled=true;host.setAttribute('aria-busy','true');const current=revision;
  try{await task(()=>current===revision);}catch(error){if(current===revision){clear();message.textContent=error.message;}}
  finally{working=false;fieldset.disabled=false;host.removeAttribute('aria-busy');}
 };
 function show(result){
  output.replaceChildren();const issues=result.errors;
  message.textContent=issues.length?`พบ ${issues.length} จุดที่ต้องแก้ ยังไม่นำเข้าข้อมูล กรุณาแก้ไฟล์แล้วเลือกใหม่`:`ตรวจผ่าน ${result.count} รายการ ตรวจรายละเอียดด้านล่างก่อนยืนยันนำเข้า`;
  if(issues.length){const list=node('ul');for(const error of issues)list.append(node('li',`แถว ${error.rowNumber} · ${error.column}: ${error.message}`));list.className='project-import-errors';output.append(list);}
  const wrap=node('div');wrap.className='project-import-table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','ตัวอย่างข้อมูลนำเข้า เลื่อนเพื่อดูทุกคอลัมน์');
  const table=node('table'),caption=node('caption',`ตัวอย่าง ${result.rows.length} รายการ · ปีการศึกษา 2568`),head=node('thead'),titles=node('tr'),body=node('tbody');titles.append(node('th','แถว'));
  for(const [i,col] of COLUMNS.entries())if(col!=='G')titles.append(node('th',`${col} · ${LABELS[i]}`));for(const th of titles.children)th.scope='col';head.append(titles);
  for(const item of result.rows){const row=node('tr');row.append(node('td',String(item.rowNumber)));for(const col of COLUMNS)if(col!=='G')row.append(node('td',item.fields[col]||'—'));body.append(row);}
  table.append(caption,head,body);wrap.append(table);output.append(wrap);
 }
 file.onchange=()=>{clear();workbook=null;sheet.replaceChildren();message.textContent='';run(async valid=>{
  if(!file.files[0])return;const loaded=await readImportFile(file.files[0]);if(!valid())return;workbook=loaded;
  loaded.sheets.forEach((item,i)=>{const option=node('option',item.name);option.value=String(i);sheet.append(option);});
  message.textContent='เลือกชีต แล้วกดตรวจข้อมูลก่อนนำเข้า';
 });};
 sheet.onchange=()=>{clear();message.textContent='กดตรวจข้อมูลสำหรับชีตที่เลือก';};
 $('check').onclick=()=>run(async valid=>{
  clear();if(!workbook)throw Error('กรุณาเลือกไฟล์ .xlsx หรือ .csv');message.textContent='กำลังตรวจข้อมูล…';
  const selected=await workbook.sheets[Number(sheet.value)].read();if(!valid())return;
  const parsed=extractImportRows(selected.grid,selected);
  if(parsed.errors.length){show({...parsed,count:parsed.rows.length});return;}
  const result=await api('/import-preview',{rows:parsed.rows,expectedDatasetId:context.datasetId});if(!valid())return;
  show(result);if(selected.formulaCount)output.prepend(node('p','ไฟล์มีสูตร: ใช้ค่าที่บันทึกล่าสุดในไฟล์ โดยไม่คำนวณสูตรใหม่ กรุณาตรวจยอดให้ตรงต้นฉบับ'));
  if(result.canImport){review=result;sourceRows=parsed.rows;save.hidden=false;}
 });
 save.onclick=()=>{
  if(!review||!sourceRows||!reason.reportValidity())return;
  run(async valid=>{
   if(!confirm(`ยืนยันสร้างโครงการใหม่ ${review.count} รายการ ปีการศึกษา 2568?`))return;
   const result=await api('/import-save',{rows:sourceRows,expectedDatasetId:context.datasetId,previewHash:review.previewHash,reason:reason.value});if(!valid())return;
   clear();file.value='';sheet.replaceChildren();workbook=null;reason.value='';message.textContent=`นำเข้าสำเร็จ ${result.importedCount} รายการ`;
   await onSaved();
  });
 };
 $('template').onclick=()=>{
  // UTF-8 BOM makes Thai text readable when opening the template in Excel.
  const url=URL.createObjectURL(new Blob(['\uFEFF'+LABELS.join(',')+'\r\n'],{type:'text/csv;charset=utf-8'}));const link=node('a');link.href=url;link.download='project-import-B-O.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return {setContext(value){const key=value?`${value.uid}:${value.datasetId}`:null,old=context?`${context.uid}:${context.datasetId}`:null;if(key!==old){revision++;clear();workbook=null;file.value='';sheet.replaceChildren();message.textContent='';reason.value='';}context=value;host.hidden=!value;}};
}
