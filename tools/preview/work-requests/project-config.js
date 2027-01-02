// The mock route supplies no application config. The live route loads the site config first.
window.SGCU_APP_CONFIG ??= {auth:{}, cache:{keys:{}}, sheets:{}, org:{defaultBaseGroups:[]}};
window.sgcuWorkHistory = {defaults: () => ({}), currentYear: () => 2569};
window.sgcuWorkShell = {render(mode) {
  document.querySelector('#work-panel .page-switch').dataset.mode = mode;
  document.querySelectorAll('#work-panel [data-staff-mode]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.staffMode === mode);
    button.setAttribute('aria-pressed', String(button.dataset.staffMode === mode));
  });
}};
window.sgcuWorkAllowedServices = ['project'];
let previewMode = 'staff';
window.sgcuTourAccount = () => ({mode:previewMode});
window.setStaffViewMode = mode => { previewMode = mode; };
