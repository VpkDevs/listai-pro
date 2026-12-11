'use strict';

(() => {
  const form = document.getElementById('draft-form');
  const title = document.getElementById('title');
  const price = document.getElementById('price');
  const description = document.getElementById('description');
  const condition = document.getElementById('condition');
  const count = document.getElementById('title-count');
  const output = document.getElementById('output');
  const text = document.getElementById('export-text');
  const feedback = document.getElementById('feedback');
  const copy = document.getElementById('copy');
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const buttons = [...document.querySelectorAll('[data-image]')];
  const image = document.getElementById('hero-image');
  const caption = document.getElementById('caption');
  const views = {
    front: ['/try/cup-front.svg', 'Illustration of a blue ceramic mug, viewed from the front', '01 / FRONT VIEW'],
    detail: ['/try/cup-top.svg', 'Overhead illustration showing the mug rim and speckled blue glaze', '02 / GLAZE DETAIL']
  };
  function selectView(key) {
    const view = views[key];
    if (!view) return;
    image.src = view[0];
    image.alt = view[1];
    caption.textContent = view[2];
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.image === key)));
  }
  function message(value, error = false) {
    feedback.textContent = value;
    feedback.dataset.error = String(error);
  }
  function render() {
    title.setCustomValidity(title.value.trim() ? '' : 'Enter a listing title.');
    description.setCustomValidity(description.value.trim() ? '' : 'Enter a description.');
    count.textContent = title.value.length + ' / 80';
    const valid = [title, price, description].every(field => field.validity.valid);
    text.value = valid ? [
      title.value.trim(), 'Asking price: ' + money.format(price.valueAsNumber),
      'Condition: ' + condition.value, '', description.value.trim()
    ].join('\n') : '';
  }
  let changes = 0;
  form.addEventListener('input', () => { changes++; render(); message(''); });
  form.addEventListener('reset', () => {
    changes++;
    queueMicrotask(() => { output.open = false; selectView('front'); render(); message('Sample restored.'); });
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    render();
    if (!form.reportValidity() || !text.value) return;
    const version = changes;
    copy.disabled = true;
    try {
      await navigator.clipboard.writeText(text.value);
      if (version === changes) message('Listing copied. Nothing was posted.');
    } catch {
      if (version !== changes) return;
      output.open = true;
      text.focus();
      text.select();
      message('Clipboard unavailable. Select and copy the text below.', true);
    } finally {
      copy.disabled = false;
      if (document.activeElement === document.body) copy.focus();
    }
  });
  buttons.forEach(button => button.addEventListener('click', () => selectView(button.dataset.image)));
  document.getElementById('editable').disabled = false;
  document.getElementById('reset').disabled = false;
  render();
})();
