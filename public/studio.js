'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const $ = Object.fromEntries([
    'catalog-count', 'search', 'status-filter', 'catalog-message', 'catalog-actions', 'retry', 'signin', 'new-listing',
    'listing-list', 'show-more', 'detail-empty', 'detail-content', 'selected-image', 'selected-sku', 'selected-title',
    'selected-price', 'checks', 'photo-note', 'export-form', 'marketplace', 'prepare', 'export-message', 'export-output',
    'output-title', 'copy-all', 'export-fields', 'export-images', 'announcer'
  ].map(id => [id, byId(id)]));
  const PAGE_SIZE = 18;
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const exportFields = [
    ['title', 'Title'], ['description', 'Description'], ['price', 'Price'], ['sku', 'SKU'],
    ['brand', 'Brand'], ['condition', 'Condition'], ['suggestedTags', 'Suggested tags'], ['hashtags', 'Hashtags']
  ];
  const routeMarketplaces = new Set(['mercari', 'poshmark', 'depop', 'grailed', 'facebook', 'whatnot']);
  let listings = [];
  let selected = null;
  let visibleCount = PAGE_SIZE;
  let currentExport = [];
  let generation = 0;
  let exportRequest = null;

  const str = value => typeof value === 'string' ? value.trim() : '';
  const numeric = value => (typeof value === 'number' || str(value)) ? Number(value) : NaN;
  const priceText = value => Number.isFinite(numeric(value)) ? currency.format(numeric(value)) : 'No price';
  const plain = value => str(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const details = item => item.listingDetails && typeof item.listingDetails === 'object' ? item.listingDetails : {};
  const listingTitle = item => str(item.title) || str(details(item).title) || 'Untitled listing';
  const statusOf = item => (str(item.status) || 'UNKNOWN').toUpperCase();
  const humanize = value => str(value).toLowerCase().split(/[_ -]+/).map(part => part ? part[0].toUpperCase() + part.slice(1) : '').join(' ');
  const countText = count => `${count} listing${count === 1 ? '' : 's'}`;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function safeThumbnail(reference) {
    if (typeof reference !== 'string' || !reference.startsWith('/uploads/')) return null;
    try {
      const url = new URL(reference, window.location.origin);
      if (url.origin === window.location.origin && url.pathname.startsWith('/uploads/') &&
          !url.search && !url.hash && !url.pathname.includes('%')) return url.pathname;
    } catch {}
    return null;
  }

  function photos(item) {
    return [details(item).imageUrls, item.imageUrls, details(item).images, item.images]
      .find(value => Array.isArray(value) && value.some(reference => str(reference)))?.filter(reference => str(reference)) || [];
  }

  function setImage(node, item) {
    const initials = listingTitle(item).split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    const reference = photos(item).map(safeThumbnail).find(Boolean);
    const placeholder = element('span', initials || 'LP');
    node.replaceChildren(placeholder);
    if (!reference) return;
    const image = element('img');
    image.loading = 'lazy';
    image.alt = '';
    image.addEventListener('error', () => {
      if (node.firstChild === image) node.replaceChildren(placeholder);
    }, { once: true });
    node.replaceChildren(image);
    image.src = reference;
  }

  function state(node, text, error = false) {
    node.textContent = text;
    node.hidden = !text;
    node.classList.toggle('error', error);
  }

  function showCatalogActions(name) {
    for (const key of ['retry', 'signin', 'new-listing']) $[key].hidden = key !== name;
    $['catalog-actions'].hidden = !name;
  }

  function select(item, shouldFocus = false) {
    if (item === selected) return;
    selected = item;
    clearExport();
    $['detail-empty'].hidden = !!item;
    $['detail-content'].hidden = !item;
    for (const button of $['listing-list'].querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.sku === item?.sku));
    }
    if (!item) return;
    setImage($['selected-image'], item);
    $['selected-sku'].textContent = `SKU / ${item.sku}`;
    $['selected-title'].textContent = listingTitle(item);
    $['selected-price'].textContent = `${priceText(item.price ?? details(item).suggestedPrice)} · ${humanize(statusOf(item))}`;
    const photoCount = photos(item).length;
    const readiness = [
      [str(item.title) || str(details(item).title), 'Title present', 'Add a title'],
      [plain(item.description) || plain(details(item).description), 'Description present', 'Add a description'],
      [numeric(item.price ?? details(item).suggestedPrice) > 0, 'Price set', 'Set a price'],
      [photoCount, `${photoCount} photo reference${photoCount === 1 ? '' : 's'}`, 'Add photos']
    ];
    $['checks'].replaceChildren(...readiness.map(([pass, good, bad]) => {
      const row = element('li', '', pass ? 'check' : 'check warn');
      const icon = element('span', pass ? '✓' : '!', 'check-icon');
      icon.setAttribute('aria-hidden', 'true');
      row.append(icon, document.createTextNode(pass ? good : bad));
      return row;
    }));
    $['photo-note'].hidden = photoCount === 0;
    if (shouldFocus && window.matchMedia('(max-width: 770px)').matches) {
      $['selected-title'].setAttribute('tabindex', '-1');
      $['selected-title'].focus();
    }
  }

  function renderCatalog() {
    const query = $['search'].value.trim().toLowerCase();
    const chosenStatus = $['status-filter'].value;
    const matches = listings.filter(item => (!chosenStatus || statusOf(item) === chosenStatus) &&
      (!query || [listingTitle(item), item.sku, str(item.brand), str(details(item).brand)].join(' ').toLowerCase().includes(query)));
    const previousFocus = document.activeElement?.dataset?.sku;
    if (selected && !matches.includes(selected)) select(null);
    $['catalog-count'].textContent = String(matches.length);
    $['catalog-count'].setAttribute('aria-label', countText(matches.length));
    $['listing-list'].replaceChildren(...matches.slice(0, visibleCount).map(item => {
      const row = element('li');
      const button = element('button', '', 'listing-button');
      button.type = 'button';
      button.dataset.sku = item.sku;
      button.setAttribute('aria-pressed', String(selected === item));
      const thumb = element('span', '', 'thumb');
      thumb.setAttribute('aria-hidden', 'true');
      setImage(thumb, item);
      const label = element('span');
      label.append(element('span', listingTitle(item), 'listing-title'), element('span', item.sku, 'listing-sku'));
      const status = statusOf(item);
      button.append(thumb, label, element('span', humanize(status), `pill${status === 'DRAFT' ? ' pill-draft' : status === 'ACTIVE' ? ' pill-active' : ''}`));
      button.addEventListener('click', () => select(item, true));
      row.append(button);
      return row;
    }));
    if (previousFocus) [...$['listing-list'].querySelectorAll('button')].find(button => button.dataset.sku === previousFocus)?.focus();
    $['show-more'].hidden = matches.length <= visibleCount;
    if ($['show-more'].hidden && document.activeElement === $['show-more']) $['listing-list'].lastElementChild?.firstElementChild?.focus();
    const action = !listings.length ? 'new-listing' : '';
    showCatalogActions(action);
    state($['catalog-message'], listings.length ? (matches.length ? countText(matches.length) : 'No listings match those filters.') : 'Your catalog is empty. Save a draft in the dashboard to get started.');
  }

  async function loadCatalog() {
    $['search'].disabled = true;
    $['status-filter'].disabled = true;
    showCatalogActions('');
    state($['catalog-message'], 'Fetching your catalog…');
    try {
      const sessionResponse = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!sessionResponse.ok) throw new Error('Session unavailable');
      const session = await sessionResponse.json();
      if (!session.authenticated && (session.googleLoginEnabled || session.hostedPreview)) {
        state($['catalog-message'], session.googleLoginEnabled ? 'Sign in to open your private seller catalog.' : 'Seller sign-in isn’t configured for this installation.');
        showCatalogActions(session.googleLoginEnabled ? 'signin' : 'new-listing');
        return;
      }
      const response = await fetch('/api/history', { cache: 'no-store' });
      if (response.status === 401) {
        state($['catalog-message'], 'Your session ended. Sign in to open your catalog.');
        showCatalogActions('signin');
        return;
      }
      if (!response.ok) throw new Error('Catalog unavailable');
      const catalog = await response.json();
      if (!Array.isArray(catalog.listings)) throw new Error('Invalid catalog');
      listings = catalog.listings.filter(item => item && typeof item.sku === 'string' && item.sku.trim()).sort((a, b) =>
        (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0)
      );
      $['status-filter'].replaceChildren(new Option('All statuses', ''));
      for (const status of [...new Set(listings.map(statusOf))].sort()) $['status-filter'].add(new Option(humanize(status), status));
      $['search'].disabled = false;
      $['status-filter'].disabled = false;
      renderCatalog();
      const linkedSku = new URLSearchParams(location.hash.slice(1)).get('sku');
      if (linkedSku) {
        const linked = listings.find(item => item.sku === linkedSku);
        if (linked) select(linked, true);
        else state($['catalog-message'], 'That listing isn’t in your catalog. Choose another listing.');
      }
    } catch {
      state($['catalog-message'], 'Couldn’t load the catalog. Check your connection and try again.', true);
      showCatalogActions('retry');
    }
  }

  function clearExport() {
    generation++;
    exportRequest?.abort();
    exportRequest = null;
    currentExport = [];
    $['export-output'].hidden = true;
    $['prepare'].disabled = false;
    state($['export-message'], '');
  }

  async function copy(value, label, button) {
    try {
      await navigator.clipboard.writeText(value);
      $['announcer'].textContent = `${label} copied.`;
      const original = button.dataset.label || button.textContent;
      button.dataset.label = original;
      button.textContent = 'Copied!';
      clearTimeout(button.copyTimer);
      button.copyTimer = setTimeout(() => { button.textContent = original; }, 1600);
    } catch {
      const scratch = element('textarea');
      scratch.value = value;
      scratch.setAttribute('aria-label', `${label} to copy`);
      scratch.readOnly = true;
      scratch.style.width = '100%';
      scratch.style.minHeight = '6rem';
      $['export-output'].querySelector('textarea')?.remove();
      $['export-output'].append(scratch);
      scratch.select();
      scratch.focus();
      state($['export-message'], 'Clipboard access is unavailable. Copy the selected text manually.');
    }
  }

  function buildOutput(payload, marketplace) {
    const safe = payload.copyPaste;
    if (!safe || typeof safe !== 'object') throw new Error('Invalid listing export');
    currentExport = exportFields.flatMap(([key, label]) => {
      let value = key === 'price' ? (Number.isFinite(numeric(safe[key])) ? priceText(safe[key]) : '') : str(safe[key]);
      if (key === 'description') value = value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div|li)>/gi, '\n').replace(/<[^>]*>/g, '').trim();
      if (key === 'condition') value = humanize(value);
      return value ? [[label, value]] : [];
    });
    if (!currentExport.length) throw new Error('Empty listing export');
    $['output-title'].textContent = `${marketplace} export`;
    $['export-fields'].replaceChildren(...currentExport.map(([label, value]) => {
      const row = element('div', '', 'result-row');
      const data = element('div');
      data.append(element('dt', label), element('dd', value));
      const button = element('button', 'Copy', 'button secondary result-copy');
      button.type = 'button';
      button.setAttribute('aria-label', `Copy ${label.toLowerCase()}`);
      button.addEventListener('click', () => copy(value, label, button));
      row.append(data, button);
      return row;
    }));
    $['export-output'].querySelector('textarea')?.remove();
    const photoCount = Array.isArray(payload.images) ? payload.images.filter(url => str(url)).length : 0;
    $['export-images'].textContent = photoCount
      ? `${photoCount} photo reference${photoCount === 1 ? '' : 's'} saved with this listing. Upload the originals separately.`
      : 'No photos came through. Add images in the dashboard before posting.';
    $['export-output'].hidden = false;
    $['output-title'].focus();
  }

  async function prepare(event) {
    event.preventDefault();
    const sku = selected?.sku;
    const slug = $['marketplace'].value;
    const marketName = $['marketplace'].selectedOptions[0]?.textContent;
    if (!sku || !routeMarketplaces.has(slug)) return;
    clearExport();
    const current = generation;
    exportRequest = new AbortController();
    $['prepare'].disabled = true;
    state($['export-message'], `Preparing the ${marketName} handoff…`);
    try {
      const response = await fetch(`/api/export/${slug}`, {
        method: 'POST', signal: exportRequest.signal, cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sku })
      });
      if (current !== generation) return;
      if (response.status === 404) {
        state($['export-message'], 'This listing is no longer in your catalog. Refresh and choose another.', true);
        return;
      }
      if (!response.ok) throw new Error('Export unavailable');
      const payload = await response.json();
      if (current !== generation) return;
      if (payload.success !== true || payload.sku !== sku) throw new Error('Unexpected listing export');
      buildOutput(payload, marketName);
      state($['export-message'], 'Ready to copy. Nothing has been posted.');
    } catch (error) {
      if (current === generation && error.name !== 'AbortError') {
        state($['export-message'], 'Couldn’t prepare the export. Try again or switch marketplaces.', true);
      }
    } finally {
      if (current === generation) {
        $['prepare'].disabled = false;
        exportRequest = null;
      }
    }
  }

  $['retry'].addEventListener('click', loadCatalog);
  for (const [key, event] of [['search', 'input'], ['status-filter', 'change']]) {
    $[key].addEventListener(event, () => { visibleCount = PAGE_SIZE; renderCatalog(); });
  }
  $['show-more'].addEventListener('click', () => { visibleCount += PAGE_SIZE; renderCatalog(); });
  $['marketplace'].addEventListener('change', clearExport);
  $['export-form'].addEventListener('submit', prepare);
  $['copy-all'].addEventListener('click', () => {
    if (currentExport.length) copy(currentExport.map(([label, value]) => `${label}: ${value}`).join('\n\n'), 'Listing', $['copy-all']);
  });
  loadCatalog();
})();
