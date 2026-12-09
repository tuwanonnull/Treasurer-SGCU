// Full-site preview: one signer editor, backed only by the local fixture API.
export async function setupAnnualWorkspace(){
 const $=id=>document.getElementById(id);
 $('academicYearPanel')?.remove();
 const requested=new URLSearchParams(location.search).get('previewDocuments')==='1'||location.hash==='#academic-years-staff';
 window.sgcuProjectHub={selected:requested?'documents':'projects',select(tab){
  this.selected=tab==='documents'?'documents':'projects';
  document.querySelectorAll('[data-project-hub-panel]').forEach(el=>el.hidden=el.dataset.projectHubPanel!==this.selected);
  document.querySelector('[data-project-hub-entry]').hidden=this.selected==='documents';
  document.querySelectorAll('[data-project-hub-tab]').forEach(el=>{
   const active=el.dataset.projectHubTab===this.selected;
   el.classList.toggle('is-active',active);el.setAttribute('aria-selected',String(active));el.tabIndex=active?0:-1;
  });
  window.dispatchEvent(new CustomEvent('sgcu:project-hub-tab',{detail:{tab:this.selected}}));
 }};
 const tabs=[...document.querySelectorAll('[data-project-hub-tab]')];
 for(const tab of tabs){
  tab.onclick=()=>window.sgcuProjectHub.select(tab.dataset.projectHubTab);
  tab.onkeydown=e=>{
   const index=tabs.indexOf(tab),next=e.key==='ArrowRight'?(index+1)%tabs.length:e.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
   if(next<0)return;e.preventDefault();tabs[next].focus();tabs[next].click();
  };
 }
 window.sgcuProjectHub.select(window.sgcuProjectHub.selected);
 await import('/annual-signers.js');
}
