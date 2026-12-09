'use strict';

// Adjustments are stored in master-image pixels, separately for the two compositions.
const panel = document.querySelector('#panel');
const editorButton = document.querySelector('#edit');
const selection = document.querySelector('#layer');
const shown = document.querySelector('#shown');
const dx = document.querySelector('#dx');
const dy = document.querySelector('#dy');
const zoom = document.querySelector('#zoom');
const storageKey = 'snowbound-study.layers.v2';
let offsets = {tall:{},wide:{}};
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved?.wide && saved?.tall) offsets = saved;
} catch { /* Local file settings can disable browser storage. */ }
for (const [id,label] of Object.entries(labels)) selection.add(new Option(label,id));
selection.value = 'fir';
function readAdjustment(id) {
  return offsets[view][id] || {visible:true,x:0,y:0,scale:100};
}
function apply(id) {
  const node = nodes.get(id), edit = readAdjustment(id);
  const [,,width,height] = bounds(id);
  node.hidden = !edit.visible;
  node.style.transform = 'translate('+100*edit.x/width+'%,'+100*edit.y/height+'%) scale('+edit.scale/100+')';
}
function syncInputs() {
  const edit = readAdjustment(selection.value);
  shown.checked = edit.visible;
  dx.value = edit.x;
  dy.value = edit.y;
  zoom.value = edit.scale;
}
function save() {
  try { localStorage.setItem(storageKey,JSON.stringify(offsets)); } catch { /* Session-only edits still work. */ }
}
function update() {
  if (![dx,dy,zoom].every(input=>input.value!=='' && input.validity.valid)) return;
  offsets[view][selection.value] = {visible:shown.checked,x:dx.valueAsNumber,y:dy.valueAsNumber,scale:zoom.valueAsNumber};
  apply(selection.value);
  save();
}
function refresh() { for (const id of nodes.keys()) apply(id); syncInputs(); }
selection.addEventListener('change',syncInputs);
for (const input of [shown,dx,dy,zoom]) input.addEventListener('input',update);
document.querySelector('#restore').addEventListener('click',()=>{
  delete offsets[view][selection.value]; apply(selection.value); syncInputs(); save();
});
editorButton.addEventListener('click',()=>{
  panel.hidden = !panel.hidden;
  editorButton.setAttribute('aria-expanded',String(!panel.hidden));
  if (!panel.hidden) selection.focus();
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !panel.hidden) { editorButton.click(); editorButton.focus(); }
});
room.addEventListener('roomlayout',refresh);
refresh();
