(() => {
  const $=id=>document.getElementById(id);
  const text=(id,label,hint='',wide=false)=>({id,label,hint,wide,type:'text',required:true});
  const select=(id,label,options)=>({id,label,options,type:'select',required:true});
  const area=(id,label,hint='')=>({...text(id,label,hint,true),type:'textarea'});
  const date=(id,label,hint='')=>({id,label,hint,type:'date',required:true});
  const number=(id,label,min='0',step='1')=>({id,label,type:'number',min,step,required:true});
  const groups=['องค์การบริหารสโมสรนิสิต','ชมรม'];
  const organizations=['ฝ่ายกิจกรรมนิสิต','ชมรมดนตรี'];
  const schemas={
    borrow:{title:'ยืม–คืนพัสดุ',sections:[
      {title:'ผู้รับผิดชอบการยืม',hint:'เลือกองค์กรและหน่วยงานที่ใช้พัสดุ',fields:[select('group','ประเภทองค์กร',groups),{...text('year','ปีการศึกษา'),readonly:true},select('mode','รูปแบบการยืม',['ยืมในนามฝ่าย','ยืมภายใต้โครงการ']),{...select('project','รหัสโครงการ',['SGCU-069-001 · โครงการตัวอย่าง']),condition:true},select('organization','หน่วยงาน',organizations),area('purpose','รายละเอียดการใช้งาน','ระบุกิจกรรม สถานที่ และวัตถุประสงค์')]},
      {title:'รายการพัสดุที่ต้องการยืม',hint:'เลือกจากรายการจำลอง แล้วระบุจำนวน เพิ่มได้หลายรายการ',assets:true,fields:[]},
      {title:'กำหนดวันรับ–คืนพัสดุ',hint:'วันรับพัสดุจันทร์หรือพฤหัส เวลา 16.00 น. ตามแบบฟอร์มเดิม',fields:[date('pickup','วันที่รับพัสดุ'),date('return','วันที่คืนพัสดุ','คืนได้ทุกวัน โดยไม่ก่อนวันรับพัสดุ')]}
    ],sample:{group:groups[0],year:'2569',mode:'ยืมในนามฝ่าย',organization:organizations[0],purpose:'ใช้จัดกิจกรรมต้อนรับนิสิต ณ อาคารกิจกรรม',pickup:'2026-12-03',return:'2026-12-04',asset1:'A001',qty1:'2'}},
    budget:{title:'ยื่นของบประมาณ',sections:[
      {title:'องค์กรและรอบรับคำขอ',hint:'ในระบบจริงข้อมูลส่วนนี้ขึ้นกับสิทธิ์ผู้แทนองค์กร',fields:[select('group','ประเภทองค์กร',groups),select('organization','ฝ่าย / ชมรม',organizations),{...select('round','รอบรับคำขอ',['รอบที่ 1 · ปีการศึกษา 2569']),wide:true}]},
      {title:'ข้อมูลโครงการ',hint:'ระบุชื่อและสถานที่จัดกิจกรรม',fields:[text('title','ชื่อโครงการ','',true),text('location','สถานที่ที่ทำกิจกรรม','',true)]},
      {title:'ช่วงดำเนินงานและงบประมาณ',hint:'กรอกจำนวนคนเป็นจำนวนเต็ม และประมาณการรายจ่ายเป็นบาท',fields:[date('prep','วันเริ่มเตรียมงาน'),date('end','วันสุดท้ายปฏิบัติงาน'),number('operators','นิสิตผู้ปฏิบัติงาน'),number('participants','นิสิตผู้เข้าร่วมงาน'),{...number('expense','ประมาณการรายจ่าย (บาท)','0','0.01'),wide:true}]},
      {title:'คำอธิบายประกอบคำขอ',hint:'ระบุเป้าหมาย รูปแบบกิจกรรม เหตุผลการใช้งบ และผลลัพธ์ที่คาดหวัง',fields:[area('description','คำอธิบาย')]}
    ],sample:{group:groups[0],organization:organizations[0],round:'รอบที่ 1 · ปีการศึกษา 2569',title:'โครงการพัฒนากิจกรรมนิสิต',location:'อาคารกิจกรรมนิสิต',prep:'2026-12-01',end:'2026-12-10',operators:'25',participants:'180',expense:'35000',description:'จัดกิจกรรมเสริมทักษะและเปิดพื้นที่แลกเปลี่ยนความรู้'}},
    booking:{title:'จองห้องประชุม',sections:[
      {title:'ห้องและวันเวลา',hint:'เลือกห้องและช่วงเวลาที่ต้องการใช้',fields:[{...select('room','ห้องประชุม',['ห้องประชุม 1','ห้องประชุม 2']),wide:true}, {...date('date','วันที่'),wide:true},{id:'start',label:'เวลาเริ่ม',type:'time',required:true},{id:'end',label:'เวลาสิ้นสุด',type:'time',required:true}]},
      {title:'รายละเอียดการใช้ห้อง',hint:'ระบุหัวข้อประชุมหรือกิจกรรม',fields:[area('purpose','วัตถุประสงค์การใช้ห้อง')]}
    ],sample:{room:'ห้องประชุม 1',date:'2026-12-01',start:'09:00',end:'11:00',purpose:'ประชุมเตรียมกิจกรรมต้อนรับนิสิต'}}
  };
  const assets={A001:'ปลั๊กพ่วง',A002:'โต๊ะพับ',A003:'เก้าอี้'};
  let assetIds=[1],nextAssetId=2;
  function syncAssets(){schemas.borrow.sections[1].fields=assetIds.flatMap(id=>[{...select('asset'+id,'รหัสพัสดุ',Object.keys(assets)),assetId:id},{...text('assetName'+id,'ชื่อพัสดุ'),required:false,readonly:true,assetId:id},{...number('qty'+id,'จำนวน','1'),assetId:id}]);}
  syncAssets();
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  let kind='borrow',attempted=false;
  const drafts={borrow:{year:'2569'},budget:{},booking:{}};
  const fields=()=>schemas[kind].sections.flatMap(section=>section.fields);
  function fieldHtml(field){
    const attrs=`id="field-${field.id}" name="${field.id}" class="sg-input" aria-describedby="hint-${field.id} error-${field.id}" ${field.required?'required':''} ${field.readonly?'readonly':''}`;
    const control=field.type==='select'?`<select ${attrs}><option value="">เลือก${field.label}</option>${field.options.map(option=>`<option>${esc(option)}</option>`).join('')}</select>`:field.type==='textarea'?`<textarea ${attrs}></textarea>`:`<input ${attrs} type="${field.type}" ${field.min!=null?`min="${field.min}" step="${field.step}"`:''}>`;
    return `<div id="wrap-${field.id}" class="sg-field ${field.wide?'is-wide':''}"><label for="field-${field.id}">${field.label}${field.required?' <span aria-hidden="true">*</span>':''}</label>${control}<p id="hint-${field.id}" class="sg-hint">${field.hint||''}</p><p id="error-${field.id}" class="sg-error" hidden></p></div>`;
  }
  function render(){
    $('form-title').textContent=schemas[kind].title;
    const sections=schemas[kind].sections;
    $('form-sections').innerHTML=sections.map(section=>`<fieldset class="form-section"><legend>${section.title}</legend><p>${section.hint}</p><div class="form-fields ${section.assets?'asset-fields':''}">${section.fields.map(fieldHtml).join('')}</div>${section.assets?`<div class="asset-actions"><button type="button" class="form-button" id="add-asset">+ เพิ่มรายการพัสดุ</button>${assetIds.length>1?'<button type="button" class="form-button" id="remove-asset">ลบรายการสุดท้าย</button>':''}</div>`:''}</fieldset>`).join('');
    for(const field of fields())$(`field-${field.id}`).value=drafts[kind][field.id]||'';
    updateConditions();
    attempted=false;$('form-errors').hidden=true;$('error-list').replaceChildren();
    $('form-feedback').textContent='ทดลองได้โดยไม่มีการส่งข้อมูลจริง';
  }
  function updateConditions(){
    if(kind!=='borrow')return;
    const project=$('field-mode').value==='ยืมภายใต้โครงการ';
    $('wrap-project').hidden=!project;$('field-project').disabled=!project;
    for(const id of assetIds)$('field-assetName'+id).value=assets[$('field-asset'+id).value]||'';
  }
  $('form-sections').addEventListener('click',event=>{
    if(event.target.id!=='add-asset'&&event.target.id!=='remove-asset')return;
    snapshot();
    if(event.target.id==='add-asset')assetIds.push(nextAssetId++);
    else {const id=assetIds.pop();for(const key of ['asset','assetName','qty'])delete drafts.borrow[key+id];}
    syncAssets();render();
    if(event.target.id==='add-asset')$('field-asset'+assetIds.at(-1)).focus();else $('add-asset').focus();
  });
  function snapshot(){drafts[kind]=Object.fromEntries(fields().map(field=>[field.id,$(`field-${field.id}`).value]));}
  function validate(){
    const errors=[];
    for(const field of fields()){
      const input=$(`field-${field.id}`);if(input.disabled||field.readonly){input.removeAttribute('aria-invalid');$(`error-${field.id}`).hidden=true;continue;}let message='';
      if(input.validity.badInput)message='กรุณากรอกจำนวนให้ถูกต้อง';
      else if(field.required&&!input.value.trim())message=`กรุณากรอก${field.label}`;
      else if(input.validity.typeMismatch)message='กรุณากรอกอีเมลให้ถูกต้อง';
      else if(input.validity.rangeUnderflow)message='จำนวนต้องไม่น้อยกว่า '+field.min;
      else if(input.validity.stepMismatch)message=field.step==='1'?'กรุณากรอกจำนวนเต็ม':'กรอกทศนิยมได้ไม่เกิน 2 ตำแหน่ง';
      if(kind==='booking'&&field.id==='end'&&input.value&&$('field-start').value&&input.value<=$('field-start').value)message='เวลาเลิกต้องอยู่หลังเวลาเริ่ม';
      if(kind==='borrow'&&field.id==='return'&&input.value&&$('field-pickup').value&&input.value<$('field-pickup').value)message='วันที่คืนต้องไม่ก่อนวันรับ';
      if(kind==='borrow'&&field.id==='pickup'&&input.value&&![1,4].includes(new Date(input.value+'T00:00:00Z').getUTCDay()))message='รับพัสดุได้วันจันทร์หรือพฤหัส';
      if(kind==='budget'&&field.id==='end'&&input.value&&$('field-prep').value&&input.value<$('field-prep').value)message='วันสุดท้ายต้องไม่ก่อนวันเริ่มเตรียมงาน';
      input.setAttribute('aria-invalid',String(Boolean(message)));
      $(`error-${field.id}`).textContent=message;$(`error-${field.id}`).hidden=!message;
      if(message)errors.push({id:input.id,message});
    }
    $('form-errors').hidden=!errors.length;
    $('error-list').innerHTML=errors.map(error=>`<li><a href="#${error.id}">${esc(error.message)}</a></li>`).join('');
    return errors;
  }
  $('sample-form').addEventListener('input',()=>{updateConditions();snapshot();$('form-feedback').textContent='มีข้อมูลที่ยังไม่ได้บันทึก';if(attempted)validate();});
  $('sample-form').addEventListener('change',()=>{updateConditions();snapshot();$('form-feedback').textContent='มีข้อมูลที่ยังไม่ได้บันทึก';if(attempted)validate();});
  $('sample-form').addEventListener('submit',event=>{event.preventDefault();attempted=true;const errors=validate();if(errors.length){$('form-feedback').textContent=`กรุณาแก้ไข ${errors.length} จุด`;$('form-errors').focus();return;}snapshot();$('form-feedback').textContent='บันทึกตัวอย่างแล้ว · ไม่มีการส่งข้อมูลจริง';});
  $('error-list').addEventListener('click',event=>{const link=event.target.closest('a');if(link){event.preventDefault();document.querySelector(link.getAttribute('href')).focus();}});
  $('cancel').addEventListener('click',()=>{drafts[kind]=kind==='borrow'?{year:'2569'}:{};if(kind==='borrow'){assetIds=[1];nextAssetId=2;syncAssets();}render();$('form-feedback').textContent='ยกเลิกและล้างข้อมูลตัวอย่างแล้ว';});
  $('fill-demo').addEventListener('click',()=>{drafts[kind]={...schemas[kind].sample};if(kind==='borrow'){assetIds=[1];nextAssetId=2;syncAssets();}render();$('form-feedback').textContent='เติมข้อมูลตัวอย่างแล้ว ลองแก้ไขหรือบันทึกได้';});
  document.querySelectorAll('[name=example]').forEach(input=>input.addEventListener('change',()=>{snapshot();kind=input.value;render();}));
  const groupingDescriptions={
    inset:'อิงหน้ายืมพัสดุ: กรอบย่อยแยกแต่ละกลุ่ม พื้นขาวไล่ชมพูอ่อน หัวข้อและคำอธิบายอยู่ภายในกรอบ',
    tinted:'อิงหน้าของบประมาณ: กลุ่มพื้นชมพูอ่อน หัวข้อชมพูเด่น ใช้ช่องหลายคอลัมน์และช่องเต็มแถวตามชนิดข้อมูล',
    single:'อิงหน้าห้องประชุม: รวมในกรอบเดียว ช่องเรียงต่อเนื่อง ใช้ระยะห่างแบ่งช่วงแทนกรอบย่อย เหมาะกับฟอร์มสั้น',
  };
  function applyGrouping(){
    document.body.dataset.grouping=$('grouping').value;
    $('grouping-description').textContent=groupingDescriptions[$('grouping').value];
  }
  $('grouping').addEventListener('change',applyGrouping);
  applyGrouping();
  const system=matchMedia('(prefers-color-scheme: dark)');
  function theme(){document.documentElement.dataset.theme=$('theme').value==='system'?(system.matches?'dark':'light'):$('theme').value;}
  $('theme').addEventListener('change',theme);system.addEventListener('change',theme);
  $('font').addEventListener('change',()=>document.documentElement.style.setProperty('--font-body',`"${$('font').value}", sans-serif`));
  render();theme();
})();
