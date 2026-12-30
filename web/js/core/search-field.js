// Route a clear action through the same listeners as editing and committing the field.
document.addEventListener("click", event => {
  const button = event.target.closest("[data-clear-search]");
  if (!button) return;
  const input = button.parentElement.querySelector('input[type="search"]');
  input.focus();
  if (!input.value) return;
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
