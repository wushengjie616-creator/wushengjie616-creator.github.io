'use strict';

// Local file origins differ across browsers. Read the packaged copy locally
// so the canvas can encode pixels without changing browser security settings.
function sceneMedia(path) {
  return typeof offlineMedia==='undefined' ? path : offlineMedia[path];
}
if (typeof offlineMedia!=='undefined') {
  document.querySelector('picture source').srcset=sceneMedia('assets/tall-shell.webp');
  document.querySelector('.plate').src=sceneMedia('assets/wide-shell.webp');
}
