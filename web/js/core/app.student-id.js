/* Student IDs stay canonical in storage; grouping is presentation only. */
function normalizeStudentId(value) {
  return String(value ?? "").trim().replace(/\s+/g, "");
}
function formatStudentId(value) {
  const original = String(value ?? "").trim();
  const digits = normalizeStudentId(original);
  return /^\d{10}$/.test(digits)
    ? `${digits.slice(0, 3)} ${digits.slice(3, 8)} ${digits.slice(8)}`
    : original;
}
// Format completed manual entries without moving the caret during typing.
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("focusout", (event) => {
    if (event.target.matches?.("#loginProfileStudentId, #orgStructureStudentId")) {
      event.target.value = formatStudentId(event.target.value);
    }
  });
}
