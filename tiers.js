const tierNames = ['S', 'A', 'B', 'C', 'D', 'Unranked'];
let tierLists = [];
let activeTierId = '';
let tierOwner = '';
let draggingTierCard = '';
let editingTierCard = '';
let tierSearchResults = [];
let tierSearchVersion = 0;

function tierId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function activeTierList() {
  return tierLists.find(function (list) { return list.id === activeTierId; });
}

function mediaKey(media) {
  return JSON.stringify([media.type, media.title, media.year || 0]);
}

function saveTierLists() {
  try {
    storage.save('tiers:' + currentLogin, tierLists);
    return true;
  } catch (error) {
    tierLists = storage.load('tiers:' + currentLogin) || [];
    if (!activeTierList()) activeTierId = tierLists.length ? tierLists[0].id : '';
    $('tier-message').textContent = 'Could not save. Browser storage may be full.';
    renderTierLists();
    return false;
  }
}

function tierMessage(message) {
  $('tier-message').textContent = message;
}

function renderTierPreviews() {
  const previews = $('tier-previews');
  previews.replaceChildren();
  if (!tierLists.length) {
    previews.append(make('p', 'tier-preview-empty', 'No tier lists yet. Create your first list to get started.'));
    return;
  }
  tierLists.slice().reverse().forEach(function (list) {
    const link = make('a', 'tier-preview-card');
    link.href = '#tier-lists/' + list.id;
    const preview = make('div', 'tier-preview');
    preview.setAttribute('aria-hidden', 'true');
    tierNames.slice(0, 5).forEach(function (row) {
      const line = make('div', 'tier-preview-row tier-row-' + row.toLowerCase());
      const label = make('span', 'tier-row-label', row);
      const images = make('div', 'tier-preview-images');
      list.cards.filter(function (card) { return card.row === row; }).slice(0, 60).forEach(function (card) {
        const tile = make('span', 'tier-preview-tile');
        if (card.cover) {
          const image = make('img');
          image.alt = '';
          image.src = card.cover;
          image.addEventListener('error', function () { tile.textContent = card.title; }, { once: true });
          tile.append(image);
        } else {
          tile.textContent = card.title;
        }
        images.append(tile);
      });
      line.append(label, images);
      preview.append(line);
    });
    const caption = make('div', 'tier-preview-caption');
    caption.append(make('b', '', list.name), make('span', '', list.cards.length + ' titles'));
    link.append(preview, caption);
    previews.append(link);
  });
}

function makeTierCard(card) {
  const button = make('button', 'tier-card');
  button.type = 'button';
  button.draggable = true;
  button.dataset.cardId = card.id;
  button.title = card.title;
  button.setAttribute('aria-label', 'Move ' + card.title);
  if (card.cover) {
    const image = make('img');
    image.alt = '';
    image.src = card.cover;
    image.addEventListener('error', function () {
      button.replaceChildren(make('span', 'tier-card-label', card.title));
    }, { once: true });
    button.append(image);
  } else {
    button.append(make('span', 'tier-card-label', card.title));
  }
  button.addEventListener('dragstart', function (event) {
    draggingTierCard = card.id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', card.id);
    button.classList.add('dragging');
  });
  button.addEventListener('dragend', function () {
    draggingTierCard = '';
    button.classList.remove('dragging');
    document.querySelectorAll('.tier-drop-active').forEach(function (zone) {
      zone.classList.remove('tier-drop-active');
    });
  });
  button.addEventListener('click', function () { openTierCard(card.id); });
  return button;
}

function moveTierCard(cardId, row, targetId, after) {
  const list = activeTierList();
  if (!list || !tierNames.includes(row) || cardId === targetId) return;
  const card = list.cards.find(function (item) { return item.id === cardId; });
  if (!card) return;
  const remaining = list.cards.filter(function (item) { return item.id !== cardId; });
  let index = targetId ? remaining.findIndex(function (item) { return item.id === targetId; }) : -1;
  if (index < 0) index = remaining.length;
  else if (after) index++;
  card.row = row;
  remaining.splice(index, 0, card);
  list.cards = remaining;
  if (saveTierLists()) tierMessage('');
  renderTierLists();
}

function renderTierBoard(list) {
  const board = $('tier-board');
  board.replaceChildren();
  if (!list) return;
  tierNames.forEach(function (row) {
    const line = make('div', 'tier-row tier-row-' + row.toLowerCase());
    const label = make('div', 'tier-row-label', row);
    const zone = make('div', 'tier-drop-zone');
    list.cards.filter(function (card) { return card.row === row; }).forEach(function (card) {
      zone.append(makeTierCard(card));
    });
    zone.addEventListener('dragover', function (event) {
      if (!draggingTierCard) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      zone.classList.add('tier-drop-active');
    });
    zone.addEventListener('dragleave', function (event) {
      if (!zone.contains(event.relatedTarget)) zone.classList.remove('tier-drop-active');
    });
    zone.addEventListener('drop', function (event) {
      event.preventDefault();
      zone.classList.remove('tier-drop-active');
      if (!draggingTierCard) return;
      const target = event.target.closest('.tier-card');
      const rect = target ? target.getBoundingClientRect() : null;
      moveTierCard(draggingTierCard, row, target ? target.dataset.cardId : '', rect && event.clientX > rect.left + rect.width / 2);
      draggingTierCard = '';
    });
    line.append(label, zone);
    board.append(line);
  });
}

function renderTierLists() {
  if (!$('tier-overview').hidden) renderTierPreviews();
  const list = activeTierList();
  $('tier-editor-title').textContent = list ? list.name : '';
  $('tier-name').value = list ? list.name : '';
  $('tier-name-form').hidden = !list;
  $('tier-delete').hidden = !list;
  $('tier-board').hidden = !list;
  document.querySelector('.tier-add-panel').hidden = !list;
  renderTierBoard(list);
  renderTierSearchResults();

  const available = library ? library.entries.map(function (entry, index) {
    return { media: entry.media, index: index };
  }).filter(function (item) {
    return !list || !list.cards.some(function (card) { return card.sourceKey === mediaKey(item.media); });
  }) : [];
  $('tier-library').replaceChildren(...available.map(function (item) {
    const option = make('option', '', item.media.title + ' · ' + mediaInfo(item.media));
    option.value = item.index;
    return option;
  }));
  $('tier-library').disabled = !available.length;
  $('tier-library-form').querySelector('button').disabled = !available.length;
  if (!available.length) {
    const option = make('option', '', 'No more library titles');
    $('tier-library').append(option);
  }
}

function renderTierSearchResults() {
  const results = $('tier-search-results');
  const list = activeTierList();
  results.replaceChildren();
  if (!list) return;
  tierSearchResults.forEach(function (media) {
    const key = mediaKey(media);
    const added = list.cards.some(function (card) { return card.sourceKey === key; });
    const result = make('div', 'tier-search-result');
    const info = make('div', 'tier-search-info');
    info.append(make('b', '', media.title), make('span', '', mediaInfo(media)));
    const button = make('button', '', added ? 'Added' : 'Add to list');
    button.type = 'button';
    button.disabled = added;
    button.addEventListener('click', function () { addTierCard(media, key); });
    result.append(makePoster(media), info, button);
    results.append(result);
  });
}

function addTierCard(media, sourceKey) {
  const list = activeTierList();
  if (!list) return;
  list.cards.push({
    id: tierId(),
    title: media.title,
    type: media.type,
    cover: media.cover || '',
    sourceKey: sourceKey || '',
    row: 'Unranked'
  });
  if (saveTierLists()) tierMessage('Card added to Unranked.');
  renderTierLists();
}

function openTierCard(cardId) {
  const list = activeTierList();
  const card = list && list.cards.find(function (item) { return item.id === cardId; });
  if (!card) return;
  editingTierCard = cardId;
  $('tier-card-name').textContent = card.title;
  $('tier-card-row').replaceChildren(...tierNames.map(function (row) {
    const option = make('option', '', row);
    option.value = row;
    return option;
  }));
  $('tier-card-row').value = card.row;
  updateTierCardControls();
  $('tier-card-dialog').showModal();
}

function tierCardPosition() {
  const list = activeTierList();
  const card = list && list.cards.find(function (item) { return item.id === editingTierCard; });
  if (!card) return { cards: [], index: -1 };
  const cards = list.cards.filter(function (item) { return item.row === card.row; });
  return { cards: cards, index: cards.indexOf(card), row: card.row };
}

function updateTierCardControls() {
  const position = tierCardPosition();
  $('tier-card-left').disabled = position.index <= 0;
  $('tier-card-right').disabled = position.index < 0 || position.index >= position.cards.length - 1;
}

function reorderTierCard(direction) {
  const position = tierCardPosition();
  const target = position.cards[position.index + direction];
  if (!target) return;
  moveTierCard(editingTierCard, position.row, target.id, direction > 0);
  updateTierCardControls();
}

function renderTierRoute() {
  tierSearchVersion++;
  tierSearchResults = [];
  $('tier-search-form').reset();
  $('tier-search-status').textContent = '';
  $('tier-search-results').replaceChildren();
  const route = location.hash.match(/^#tier-lists(?:\/([a-z0-9]+))?$/);
  const onTierPage = Boolean(route);
  $('tier-page').hidden = !currentLogin || !onTierPage;
  $('profile-btn').hidden = Boolean(currentLogin && onTierPage);
  if (!currentLogin) return;
  if (onTierPage) {
    if (editMode) togglePage(false);
    $('app').hidden = true;
    if (tierOwner !== currentLogin) {
      tierOwner = currentLogin;
      tierLists = storage.load('tiers:' + currentLogin) || [];
      activeTierId = tierLists.length ? tierLists[0].id : '';
    }
    const selected = route[1] && tierLists.find(function (list) { return list.id === route[1]; });
    activeTierId = selected ? selected.id : '';
    $('tier-overview').hidden = Boolean(selected);
    $('tier-editor').hidden = !selected;
    $('tier-page-heading').hidden = Boolean(selected);
    tierMessage(route[1] && !selected ? 'Tier list not found.' : '');
    if ($('tier-create-dialog').open) $('tier-create-dialog').close();
    renderTierLists();
  } else {
    $('app').hidden = false;
  }
  window.scrollTo(0, 0);
}

$('tier-new').addEventListener('click', function () {
  $('tier-create-form').reset();
  $('tier-create-error').textContent = '';
  $('tier-create-dialog').showModal();
  $('tier-create-name').focus();
});
$('tier-create-cancel').addEventListener('click', function () {
  $('tier-create-dialog').close();
});
$('tier-create-form').addEventListener('submit', function (event) {
  event.preventDefault();
  const name = $('tier-create-name').value.trim();
  if (!name) {
    $('tier-create-error').textContent = 'Enter a list name.';
    return;
  }
  const list = { id: tierId(), name: name, cards: [] };
  tierLists.push(list);
  activeTierId = list.id;
  if (!saveTierLists()) {
    $('tier-create-error').textContent = 'Could not save. Browser storage may be full.';
    return;
  }
  this.reset();
  $('tier-create-dialog').close();
  location.hash = '#tier-lists/' + list.id;
});
$('tier-name-form').addEventListener('submit', function (event) {
  event.preventDefault();
  const list = activeTierList();
  const name = $('tier-name').value.trim();
  if (!list || !name) return;
  list.name = name;
  if (saveTierLists()) tierMessage('List renamed.');
  renderTierLists();
});
$('tier-delete').addEventListener('click', function () {
  const list = activeTierList();
  if (!list || !confirm('Delete this tier list?')) return;
  tierLists = tierLists.filter(function (item) { return item.id !== list.id; });
  activeTierId = tierLists.length ? tierLists[0].id : '';
  if (saveTierLists()) location.hash = '#tier-lists';
});
$('tier-library-form').addEventListener('submit', function (event) {
  event.preventDefault();
  if (!library || $('tier-library').disabled) return;
  const entry = library.entries[Number($('tier-library').value)];
  if (entry) addTierCard(entry.media, mediaKey(entry.media));
});
$('tier-search-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const query = $('tier-search-query').value.trim();
  const listId = activeTierId;
  if (!query || !listId) return;
  const version = ++tierSearchVersion;
  tierSearchResults = [];
  renderTierSearchResults();
  $('tier-search-status').textContent = 'Searching…';
  try {
    const found = await api.search($('tier-search-type').value, query);
    if (version !== tierSearchVersion || listId !== activeTierId) return;
    tierSearchResults = found;
    $('tier-search-status').textContent = found.length ? '' : 'No results found.';
    renderTierSearchResults();
  } catch (error) {
    if (version !== tierSearchVersion || listId !== activeTierId) return;
    $('tier-search-status').textContent = 'Search is unavailable. Try again.';
  }
});
$('tier-custom-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const title = $('tier-custom-title').value.trim();
  const type = $('tier-custom-type').value;
  const file = $('tier-custom-image').files[0];
  const listId = activeTierId;
  if (!title) return;
  let cover = '';
  if (file) {
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      tierMessage('Choose an image smaller than 5 MB.');
      return;
    }
    cover = await readAvatar(file);
    if (!cover) {
      tierMessage('Could not open this image.');
      return;
    }
  }
  if (activeTierId !== listId || !currentLogin) return;
  addTierCard({ title: title, type: type, cover: cover }, '');
  this.reset();
});
$('tier-card-form').addEventListener('submit', function (event) {
  event.preventDefault();
  const position = tierCardPosition();
  if (position.row !== $('tier-card-row').value) {
    moveTierCard(editingTierCard, $('tier-card-row').value, '', false);
  }
  $('tier-card-dialog').close();
});
$('tier-card-left').addEventListener('click', function () { reorderTierCard(-1); });
$('tier-card-right').addEventListener('click', function () { reorderTierCard(1); });
$('tier-card-remove').addEventListener('click', function () {
  const list = activeTierList();
  if (!list) return;
  list.cards = list.cards.filter(function (card) { return card.id !== editingTierCard; });
  if (saveTierLists()) tierMessage('Card removed.');
  $('tier-card-dialog').close();
  renderTierLists();
});
$('tier-card-cancel').addEventListener('click', function () { $('tier-card-dialog').close(); });
window.addEventListener('hashchange', renderTierRoute);
window.addEventListener('profile-session-change', renderTierRoute);
renderTierRoute();
