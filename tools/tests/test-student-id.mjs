import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const listeners = {};
const context = vm.createContext({ document: { addEventListener: (name, callback) => { listeners[name] = callback; } } });
vm.runInContext(fs.readFileSync('web/js/core/app.student-id.js', 'utf8'), context);
for (const [input, expected] of [
  ['6631015533', '663 10155 33'], ['0012345678', '001 23456 78'],
  ['663 10155 33', '663 10155 33'], [' 663\t10155 33 ', '663 10155 33'],
  ['', ''], [null, ''], ['-', '-'], ['1234', '1234'], ['66310x5533', '66310x5533'],
]) assert.equal(context.formatStudentId(input), expected);
assert.equal(context.normalizeStudentId('663 10155 33'), '6631015533');
const field = { value: '6631015533', matches: () => true };
listeners.focusout({ target: field });
assert.equal(field.value, '663 10155 33');
assert.equal(context.normalizeStudentId(field.value), '6631015533');
const other = { value: '6631015533', matches: () => false };
listeners.focusout({ target: other });
assert.equal(other.value, '6631015533');
console.log('Student ID formatting: grouping, leading zeroes, repeated formatting, invalid values and canonical storage passed.');
