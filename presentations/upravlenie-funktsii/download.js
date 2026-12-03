'use strict';
const download = document.querySelector('#download-deck');
const status = document.querySelector('#download-status');
download.addEventListener('click', async () => {
  download.disabled = true;
  status.textContent = 'Готовлю файл…';
  try {
    const response = await fetch('deck-01-dec.json');
    if (!response.ok) throw new Error('Файл недоступен');
    const { base64 } = await response.json();
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const file = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'Lektsia_5.pptx';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status.textContent = '';
  } catch {
    status.textContent = 'Файл не загрузился. Попробуй ещё раз.';
  } finally {
    download.disabled = false;
  }
});
