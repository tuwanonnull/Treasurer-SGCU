// Work is inferred from explicit workflow stages, never from edit access alone.
export const WORK_CATEGORIES = [
 {id:'requests',label:'คำขอแก้ไขรอตรวจ'},
 {id:'documents',label:'เอกสารรอตรวจสอบ'},
 {id:'closure',label:'ติดตามเอกสารปิดโครงการ'},
 {id:'revision',label:'ติดตามเอกสารแก้ไข'}
];
export function workCategories(actor){
 const role=actor?.role;
 if(!['head','admin','secretary','assistant'].includes(role))return [];
 return WORK_CATEGORIES.filter(item=>item.id==='requests'?['head','admin'].includes(role):['closure','revision'].includes(item.id)?role!=='secretary':true);
}
export function projectWorkItems(project,actor){
 const role=actor?.role,id=actor?.id||actor?.uid;
 if(!workCategories(actor).length)return [];
 if(role==='assistant'&&(!id||project.assigneeUid!==id))return [];
 const items=[],add=(category,section)=>items.push({category,section,projectId:project.id});
 if(['head','admin'].includes(role)&&project.pendingRequestId)add('requests',null);
 if(project.statuses?.H==='ยกเลิกโครงการ'||project.statuses?.AZ==='ยกเลิกโครงการ')return items;
 const stages=role==='assistant'?{Q:['ผู้ช่วยตรวจสอบ'],Y:['ผู้ช่วยตรวจสอบ'],AZ:['รอผู้ช่วยตรวจสอบ','ผู้ช่วยเหรัญญิกตรวจสอบ']}:
  role==='secretary'?{Q:['เลขาตรวจสอบ'],Y:['เลขาตรวจสอบ']}:{AZ:['ผ่านผู้ช่วยเหรัญญิก','เหรัญญิกตรวจสอบ']};
 for(const [column,values] of Object.entries(stages))if(values.includes(project.statuses?.[column]))add('documents',({Q:'03',Y:'04',AZ:'05'})[column]);
 // Older API versions supplied generic AP/AV text for every status; also verify eligibility.
 const due=Number.isFinite(project.derived?.AW)&&project.derived.AW<=14;
 if(project.canFollow&&due&&project.statuses?.AZ==='รอส่งเอกสารปิดโครง'&&project.derived?.AP)add('closure','05');
 if(project.canFollow&&due&&project.fields?.AQ&&['ส่งให้ชมรมกลับเพื่อแก้ไข','ชมรมรับเอกสารแก้ไข'].includes(project.statuses?.AZ)&&project.derived?.AV)add('revision','05');
 return items;
}
