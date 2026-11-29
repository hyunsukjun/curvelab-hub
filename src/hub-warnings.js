// Read the active editor only. Loading, completion and ordinary filenames are not warnings.
export function editorWarnings(doc) {
  if (!doc) return [];
  const messages = [];
  if (['oscillator','granular'].includes(doc.body?.dataset.hubLab) && doc.getElementById('durationInput')?.valueAsNumber === 0) {
    messages.push('Choose an Output Duration above 0 sec.');
  }
  const duration = doc.getElementById('durationNotice')?.textContent;
  if (duration) messages.push(duration);
  const notice = doc.getElementById('fileNotice')?.textContent;
  if (notice && !notice.startsWith('WAV ready.')) messages.push(notice);
  for (const node of doc.querySelectorAll('#fileStatus, #analysisStatus')) {
    const warning = Boolean(node.dataset.warning && node.dataset.warning === node.textContent);
    if (node.id === 'analysisStatus') node.toggleAttribute('data-warning-active', warning);
    if (warning) messages.push(node.textContent);
  }
  const peak = doc.querySelector('#renderNotice.clipping');
  if (peak?.textContent) messages.push(peak.textContent);
  return messages;
}

export function watchEditorWarnings(doc, changed) {
  const observer = new MutationObserver(changed);
  for (const node of doc.querySelectorAll('#durationNotice, #fileNotice, #fileStatus, #analysisStatus, #renderNotice')) {
    observer.observe(node, {childList:true, characterData:true, subtree:true, attributes:true, attributeFilter:['class','data-warning']});
  }
}

export function showWarnings(region, messages) {
  const unique = [...new Set(messages.filter(Boolean))];
  const full = unique.join('  ·  ');
  if (region.title === full) return;
  region.title = full;
  region.hidden = !full;
  region.replaceChildren(...unique.map(text => {
    const item = document.createElement('span');
    item.className = 'warning-item';
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden','true');
    icon.textContent = '!';
    item.append(icon, document.createTextNode(text));
    return item;
  }));
}
