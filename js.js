const OMDB_KEY = 'e0d9d715';
const TYPE_NAMES = { game: 'Game', film: 'Film', series: 'Series', music: 'Music' };
const STATUS_NAMES = { plan: 'Planned', now: 'In progress', done: 'Completed', drop: 'Dropped' };
const STARS = ['No rating', '★', '★★', '★★★', '★★★★', '★★★★★'];
const MAX_REVIEW = 50;
const THEMES = [
  ['Forest', '#171c1e', '#20bd70'],
  ['Ocean', '#111d2b', '#4ca9f5'],
  ['Violet', '#20192e', '#b891ff'],
  ['Rose', '#2b1923', '#ff83af'],
  ['Sunset', '#2b1c19', '#ff9466'],
  ['Amber', '#282117', '#f3bb52'],
  ['Aqua', '#132628', '#47d8d0'],
  ['Mint', '#172821', '#83e5b2'],
  ['Lavender', '#222135', '#b5a5ef'],
  ['Cherry', '#2c171d', '#ff617b'],
  ['Cobalt', '#171c34', '#768dff'],
  ['Lime', '#202718', '#b8df61'],
  ['Copper', '#291e19', '#db956a'],
  ['Ice', '#18252d', '#8bd9f5'],
  ['Orchid', '#291a30', '#e395ed'],
  ['Slate', '#202428', '#a4b8ca']
];

function applyTheme(name) {
  const theme = THEMES.find(function (item) { return item[0] === name; }) || THEMES[0];
  const root = document.documentElement;
  root.style.setProperty('--bg', theme[1]);
  root.style.setProperty('--accent', theme[2]);
  document.querySelectorAll('.theme-option').forEach(function (button) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === theme[0]));
  });
}

function showThemeOptions() {
  const options = $('theme-options');
  options.replaceChildren();
  THEMES.forEach(function (theme) {
    const button = make('button', 'theme-option', theme[0]);
    button.type = 'button';
    button.dataset.theme = theme[0];
    button.style.setProperty('--swatch-bg', theme[1]);
    button.style.setProperty('--swatch-accent', theme[2]);
    button.addEventListener('click', function () {
      try {
        storage.save('theme:' + currentLogin, theme[0]);
        applyTheme(theme[0]);
      } catch (error) {
        $('profile-message').textContent = 'Could not save the theme.';
      }
    });
    options.append(button);
  });
  applyTheme(storage.load('theme:' + currentLogin));
}

class Media {
  constructor(title, year, type, cover) {
    this.title = title;
    this.year = year;
    this.type = type;
    this.cover = cover;
  }
}

function createMedia(type, title, year, cover) {
  return new Media(title, year, TYPE_NAMES[type] ? type : 'music', cover);
}

function mediaInfo(media) {
  return TYPE_NAMES[media.type] + (media.year ? ', ' + media.year : '');
}

class Entry {
  constructor(media, date) {
    this.media = media;
    this.date = date || new Date().toISOString().slice(0, 10);
    this.like = false;
    this.stars = 0;
    this.text = '';
    this.status = 'plan';
  }

  toData() {
    return {
      type: this.media.type,
      title: this.media.title,
      year: this.media.year,
      cover: this.media.cover,
      date: this.date,
      like: this.like,
      stars: this.stars,
      text: this.text,
      status: this.status
    };
  }
}

function entryFromData(savedEntry) {
  const entry = new Entry(
    createMedia(savedEntry.type, savedEntry.title, savedEntry.year, savedEntry.cover || ''),
    savedEntry.date
  );
  entry.like = savedEntry.like;
  entry.stars = savedEntry.stars;
  entry.text = savedEntry.text;
  entry.status = savedEntry.status;
  return entry;
}

class AppStorage {
  save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  load(key) {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  }

  remove(key) {
    localStorage.removeItem(key);
  }
}

class User {
  constructor(login, salt, hash, avatar, banner) {
    this.login = login;
    this.salt = salt;
    this.hash = hash;
    this.avatar = avatar || '';
    this.banner = banner || '';
  }
}

class AuthService {
  constructor(storage) {
    this.storage = storage;
  }

  getUsers() {
    return this.storage.load('users') || {};
  }

  hasUser(users, login) {
    return Object.prototype.hasOwnProperty.call(users, login);
  }

  getUser(login) {
    const users = this.getUsers();
    return this.hasUser(users, login) ? users[login] : null;
  }

  toHex(bytes) {
    return Array.from(bytes).map(function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
  }

  makeSalt() {
    return this.toHex(crypto.getRandomValues(new Uint8Array(16)));
  }

  async makeHash(password, salt) {
    const bytes = new TextEncoder().encode(salt + password);
    const buffer = await crypto.subtle.digest('SHA-256', bytes);
    return this.toHex(new Uint8Array(buffer));
  }

  async checkPassword(user, password) {
    const hash = await this.makeHash(password, user.salt);
    return hash === user.hash;
  }

  async register(login, password) {
    const users = this.getUsers();
    if (this.hasUser(users, login)) return false;
    const salt = this.makeSalt();
    const hash = await this.makeHash(password, salt);
    users[login] = new User(login, salt, hash);
    this.storage.save('users', users);
    this.storage.save('session', login);
    return true;
  }

  async login(login, password) {
    const user = this.getUser(login);
    if (!user || !(await this.checkPassword(user, password))) return false;
    this.storage.save('session', login);
    return true;
  }

  async changeLogin(oldLogin, newLogin, password) {
    const users = this.getUsers();
    if (newLogin === oldLogin || this.hasUser(users, newLogin)) return false;
    const user = users[oldLogin];
    if (!(await this.checkPassword(user, password))) return false;
    users[newLogin] = new User(newLogin, user.salt, user.hash, user.avatar, user.banner);
    delete users[oldLogin];
    this.storage.save('users', users);
    const entries = this.storage.load('entries:' + oldLogin);
    if (entries) {
      this.storage.save('entries:' + newLogin, entries);
      this.storage.remove('entries:' + oldLogin);
    }
    const tierLists = this.storage.load('tiers:' + oldLogin);
    if (tierLists) {
      this.storage.save('tiers:' + newLogin, tierLists);
      this.storage.remove('tiers:' + oldLogin);
    }
    this.storage.save('session', newLogin);
    return true;
  }

  getAvatar(login) {
    const user = this.getUser(login);
    return user ? user.avatar : '';
  }

  setAvatar(login, dataUrl) {
    const users = this.getUsers();
    users[login].avatar = dataUrl;
    this.storage.save('users', users);
  }

  getBanner(login) {
    const user = this.getUser(login);
    return user ? user.banner || '' : '';
  }

  setBanner(login, dataUrl) {
    const users = this.getUsers();
    users[login].banner = dataUrl;
    this.storage.save('users', users);
  }

  logout() {
    this.storage.remove('session');
  }

  getCurrent() {
    const login = this.storage.load('session');
    return login && this.getUser(login) ? login : null;
  }
}

class Library {
  constructor(storage, key) {
    this.storage = storage;
    this.key = key;
    this.entries = [];
  }

  load() {
    const data = this.storage.load(this.key) || [];
    this.entries = data.map(entryFromData);
  }

  save() {
    this.storage.save(this.key, this.entries.map(function (entry) {
      return entry.toData();
    }));
  }

  has(media) {
    return this.entries.some(function (entry) {
      return entry.media.title === media.title && entry.media.type === media.type && entry.media.year === media.year;
    });
  }

  add(entry) {
    this.entries.push(entry);
    this.save();
  }

  remove(entry) {
    const index = this.entries.indexOf(entry);
    if (index !== -1) this.entries.splice(index, 1);
    this.save();
  }

  find(text, type) {
    return this.entries.filter(function (entry) {
      const matchesTitle = entry.media.title.toLowerCase().includes(text.toLowerCase());
      const matchesType = type === '' || entry.media.type === type;
      return matchesTitle && matchesType;
    });
  }
}

class ApiClient {
  async search(type, query) {
    const encodedQuery = encodeURIComponent(query);
    if (type === 'game') return this.searchGames(encodedQuery);
    if (type === 'series') return this.searchSeries(encodedQuery);
    if (type === 'film') return this.searchFilms(encodedQuery);
    return this.searchMusic(encodedQuery);
  }

  async searchGames(encodedQuery) {
    const data = await this.getJson('game', encodedQuery);
    return (Array.isArray(data) ? data : []).map(function (gameData) {
      return createMedia('game', gameData.external || gameData.internalName || 'Untitled game', 0, gameData.thumb || '');
    });
  }

  async searchFilms(encodedQuery) {
    const data = await this.getJson('film', encodedQuery);
    if (!data || data.Response === 'False' || !Array.isArray(data.Search)) return [];
    return data.Search.map(function (filmData) {
      const year = Number(String(filmData.Year || '').slice(0, 4)) || 0;
      const cover = filmData.Poster && filmData.Poster !== 'N/A' ? filmData.Poster : '';
      return createMedia('film', filmData.Title, year, cover);
    });
  }

  async searchSeries(encodedQuery) {
    const data = await this.getJson('series', encodedQuery);
    return (Array.isArray(data) ? data : []).slice(0, 10).map(function (item) {
      const show = item.show;
      const year = show.premiered ? Number(show.premiered.slice(0, 4)) : 0;
      const cover = show.image ? show.image.medium : '';
      return createMedia('series', show.name, year, cover);
    });
  }

  async searchMusic(encodedQuery) {
    const data = await this.getJson('music', encodedQuery);
    return (data && Array.isArray(data.results) ? data.results : []).map(function (albumData) {
      const year = albumData.releaseDate ? Number(albumData.releaseDate.slice(0, 4)) : 0;
      const cover = (albumData.artworkUrl100 || '').replace('100x100', '300x300');
      return createMedia('music', albumData.collectionName + ' — ' + albumData.artistName, year, cover);
    });
  }

  async getJson(type, encodedQuery) {
    if (type === 'music') return this.getMusicJson(encodedQuery);
    const urls = {
      game: `https://www.cheapshark.com/api/1.0/games?title=${encodedQuery}&limit=10`,
      film: `https://www.omdbapi.com/?apikey=${encodeURIComponent(OMDB_KEY)}&type=movie&s=${encodedQuery}`,
      series: `https://api.tvmaze.com/search/shows?q=${encodedQuery}`
    };
    const response = await fetch(urls[type], { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Media search request failed');
    const data = await response.json();
    if (data && data.Response === 'False' && !/not found|too many results/i.test(data.Error || '')) {
      throw new Error('Media search request failed');
    }
    return data;
  }

  getMusicJson(encodedQuery) {
    return new Promise(function (resolve, reject) {
      const callback = 'mediaLibrarySearch_' + Date.now() + '_' + Math.random().toString(36).slice(2);
      const script = document.createElement('script');
      const timeout = setTimeout(function () {
        cleanup();
        reject(new Error('Music search timed out'));
      }, 15000);

      function cleanup() {
        clearTimeout(timeout);
        script.remove();
        delete window[callback];
      }

      window[callback] = function (data) {
        cleanup();
        resolve(data);
      };
      script.onerror = function () {
        cleanup();
        reject(new Error('Music search failed'));
      };
      script.src = `https://itunes.apple.com/search?term=${encodedQuery}&entity=album&limit=10&callback=${callback}`;
      document.head.append(script);
    });
  }
}

const storage = new AppStorage();
const auth = new AuthService(storage);
const api = new ApiClient();
let library = null;
let currentLogin = null;
let editMode = false;
let timer = null;
let lastQuery = 0;

function $(id) {
  return document.getElementById(id);
}

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function makePoster(media) {
  const poster = make('div', 'poster');
  if (media.cover) {
    const img = make('img');
    img.alt = media.title;
    img.addEventListener('error', function () {
      poster.replaceChildren(make('span', 'nocover', media.title));
    }, { once: true });
    img.src = media.cover;
    poster.append(img);
  } else {
    poster.append(make('span', 'nocover', media.title));
  }
  return poster;
}

function makeSelect(options, value, onChange) {
  const select = make('select');
  Object.keys(options).forEach(function (key) {
    const option = make('option', '', options[key]);
    option.value = key;
    option.selected = key === String(value);
    select.append(option);
  });
  select.addEventListener('change', function () {
    onChange(select.value);
  });
  return select;
}

function paintAvatar(element) {
  const src = auth.getAvatar(currentLogin);
  if (src) {
    element.style.backgroundImage = 'url("' + src + '")';
    element.textContent = '';
  } else {
    element.style.backgroundImage = '';
    element.textContent = currentLogin.charAt(0).toUpperCase();
  }
}

function paintProfile() {
  $('user-name').textContent = currentLogin;
  $('hero-name').textContent = currentLogin;
  paintAvatar($('user-avatar'));
  paintAvatar($('hero-avatar'));
  paintAvatar($('profile-avatar'));
  showThemeOptions();
}

function readAvatar(file) {
  return new Promise(function (resolve) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
      try {
        const size = 160;
        const canvas = make('canvas');
        canvas.width = size;
        canvas.height = size;
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (error) {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function readBanner(file) {
  return new Promise(function (resolve, reject) {
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      reject(new Error('Choose an image smaller than 12 MB.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = function () {
      URL.revokeObjectURL(url);
      const ratio = image.width / image.height;
      if (image.width < 1200 || image.height < 400 || Math.abs(ratio - 3) > 0.15) {
        reject(new Error('Use an image at least 1200 × 400 pixels with a 3:1 ratio.'));
        return;
      }
      try {
        const cropWidth = Math.min(image.width, image.height * 3);
        const cropHeight = cropWidth / 3;
        const width = Math.min(1800, Math.floor(cropWidth / 3) * 3);
        const canvas = make('canvas');
        canvas.width = width;
        canvas.height = width / 3;
        canvas.getContext('2d').drawImage(
          image, (image.width - cropWidth) / 2, (image.height - cropHeight) / 2,
          cropWidth, cropHeight, 0, 0, canvas.width, canvas.height
        );
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (error) {
        reject(new Error('Could not prepare this image.'));
      }
    };
    image.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error('Could not open this image.'));
    };
    image.src = url;
  });
}

function showResults(found) {
  const results = $('results');
  results.innerHTML = '';
  found.forEach(function (media) {
    const li = make('li', 'result');
    const caption = make('div', 'caption');
    const add = make('button');
    if (library.has(media)) {
      add.textContent = 'Already added';
      add.disabled = true;
    } else {
      add.textContent = 'Add';
      add.addEventListener('click', function () {
        library.add(new Entry(media));
        add.textContent = 'Added';
        add.disabled = true;
        renderLibrary();
      });
    }
    caption.append(make('b', '', media.title), make('span', '', mediaInfo(media)), add);
    li.append(makePoster(media), caption);
    results.append(li);
  });
}

function fillGrid(grid, entries, emptyMessage) {
  grid.classList.toggle('empty', entries.length === 0);
  if (entries.length === 0) {
    grid.textContent = emptyMessage;
    return;
  }
  grid.replaceChildren(...entries.map(function (entry) {
    const li = make('li', 'tile');
    li.classList.toggle('editable', editMode);
    li.title = entry.media.title;

    const poster = makePoster(entry.media);
    if (entry.stars) {
      poster.append(make('span', 'badge stars', '★'.repeat(entry.stars)));
    }
    if (entry.like) {
      poster.append(make('span', 'badge heart', '♥'));
    }
    poster.append(make('span', 'badge status ' + entry.status, STATUS_NAMES[entry.status]));

    li.append(poster);
    li.append(make('span', 'tile-title', entry.media.title));
    if (entry.text) {
      li.append(make('p', 'comment', entry.text.slice(0, MAX_REVIEW)));
    }
    li.addEventListener('click', function () {
      if (editMode) openDetails(entry);
    });
    return li;
  }));
}

function renderList() {
  const found = library.find($('search').value, $('filter').value);
  fillGrid($('list'), found.reverse(), 'No media matches this filter.');
  updateTypeNav();
}

function updateTypeNav() {
  const selectedType = $('filter').value;
  document.querySelectorAll('[data-filter]').forEach(function (button) {
    button.classList.toggle('active', button.dataset.filter === selectedType);
    button.setAttribute('aria-pressed', String(button.dataset.filter === selectedType));
  });
}

function renderRatings(entries) {
  const rated = entries.filter(function (entry) { return entry.stars > 0; });
  const counts = [1, 2, 3, 4, 5].map(function (stars) {
    return rated.filter(function (entry) { return entry.stars === stars; }).length;
  });
  const largest = Math.max(1, ...counts);
  const total = rated.reduce(function (sum, entry) { return sum + entry.stars; }, 0);
  $('rating-count').textContent = rated.length + (rated.length === 1 ? ' rating' : ' ratings');
  $('rating-average').textContent = rated.length ? (total / rated.length).toFixed(1) : '—';
  $('rating-bars').replaceChildren(...counts.map(function (count, index) {
    const bar = make('span', 'rating-bar');
    bar.style.height = Math.max(4, count / largest * 36) + 'px';
    bar.title = (index + 1) + ' stars: ' + count;
    return bar;
  }));

  const reviews = entries.filter(function (entry) { return entry.text; }).slice(0, 5);
  $('reviews').replaceChildren(...reviews.map(function (entry) {
    const row = make('li', 'review-row');
    const details = make('div', 'review-details');
    details.append(make('b', '', entry.media.title));
    if (entry.stars) details.append(make('span', 'review-stars', '★'.repeat(entry.stars)));
    details.append(make('p', '', entry.text));
    row.append(makePoster(entry.media), details);
    return row;
  }));
  if (!reviews.length) $('reviews').append(make('li', 'note-empty', 'No reviews yet.'));
}

function renderLibrary() {
  const newest = library.entries.slice().reverse();
  const favorites = newest.filter(function (entry) {
    return entry.like;
  });
  const featured = favorites.concat(newest).find(function (entry) {
    return entry.media.cover;
  });
  const banner = auth.getBanner(currentLogin);
  const cover = banner || (featured ? featured.media.cover : '');
  $('banner').style.setProperty('--cover', cover ? 'url(' + JSON.stringify(cover) + ')' : 'none');
  $('banner').classList.toggle('has-banner', Boolean(banner));

  $('hero-stats').textContent = newest.length + ' entries · ' + favorites.length + ' favorites';
  const selectedType = $('filter').value;
  const filtered = newest.filter(function (entry) {
    return !selectedType || entry.media.type === selectedType;
  });
  const backlog = filtered.filter(function (entry) { return entry.status === 'plan'; });
  const notes = filtered.filter(function (entry) { return entry.text; });
  fillGrid($('favorites'), favorites.slice(0, 4), 'No favorites yet.');
  fillGrid($('recent'), filtered.slice(0, 4), 'Add a title to start your diary.');
  fillGrid($('backlog'), backlog.slice(0, 3), 'No planned titles.');
  $('backlog-count').textContent = backlog.length;
  $('notes').replaceChildren(...notes.slice(0, 4).map(function (entry) {
    const item = make('li', 'note-item');
    item.append(make('b', '', entry.media.title), make('p', '', entry.text), make('small', '', entry.date));
    return item;
  }));
  if (!notes.length) $('notes').append(make('li', 'note-empty', 'No notes yet.'));
  renderRatings(filtered);
  renderList();
}

function openDetails(entry) {
  const dialog = $('details');
  const body = make('div', 'body');
  const controls = make('div', 'controls');
  let stars = entry.stars;
  let status = entry.status;

  controls.append(makeSelect(STARS, stars, function (v) {
    stars = Number(v);
  }));
  controls.append(makeSelect(STATUS_NAMES, status, function (v) {
    status = v;
  }));
  const likeLabel = make('label');
  const like = make('input');
  like.type = 'checkbox';
  like.checked = entry.like;
  likeLabel.append(like, ' Favorite');
  controls.append(likeLabel);
  const text = make('textarea');
  text.placeholder = 'Review (up to ' + MAX_REVIEW + ' characters)';
  text.maxLength = MAX_REVIEW;
  text.value = entry.text.slice(0, MAX_REVIEW);
  const actions = make('div', 'actions');

  const del = make('button', 'danger', 'Delete');
  del.addEventListener('click', function () {
    library.remove(entry);
    dialog.close();
  });

  const save = make('button', 'primary', 'Save');
  save.addEventListener('click', function () {
    entry.stars = stars;
    entry.status = status;
    entry.like = like.checked;
    entry.text = text.value.trim();
    library.save();
    dialog.close();
  });

  actions.append(del, save);

  body.append(make('b', '', entry.media.title), make('span', '', mediaInfo(entry.media)), controls, text, actions);
  const sheet = make('div', 'sheet');
  sheet.append(makePoster(entry.media), body);
  dialog.replaceChildren(sheet);
  dialog.showModal();
}

async function runSearch() {
  clearTimeout(timer);
  const id = ++lastQuery;
  const query = $('search-query').value.trim();
  if (query.length < 2) {
    $('results').innerHTML = '';
    $('message').textContent = '';
    return;
  }

  $('message').textContent = 'Searching...';

  try {
    const found = await api.search($('search-type').value, query);
    if (id !== lastQuery || !library || !editMode) return;
    $('message').textContent = found.length ? '' : 'No results found';
    showResults(found);
  } catch (error) {
    if (id !== lastQuery || !library || !editMode) return;
    $('results').replaceChildren();
    $('message').textContent = 'Search is unavailable right now. Try again in a moment.';
  }
}

function togglePage(showProfile) {
  editMode = showProfile;
  lastQuery++;
  document.body.classList.toggle('editing', editMode);
  $('app').hidden = false;
  $('profile').hidden = !editMode;
  $('add-toggle').hidden = !editMode;
  $('add-panel').hidden = true;
  $('search-query').value = '';
  $('results').replaceChildren();
  $('message').textContent = '';
  $('profile-btn').textContent = editMode ? 'Done editing' : 'Edit profile';
  $('profile-btn').setAttribute('aria-pressed', String(editMode));
  $('profile-message').textContent = '';
  $('login-form').reset();
  renderLibrary();
}

function openLibrary(login) {
  currentLogin = login;
  library = new Library(storage, 'entries:' + login);
  library.load();
}

function showApp(login) {
  openLibrary(login);
  $('auth').hidden = true;
  $('user-bar').hidden = false;
  $('add-panel').hidden = true;
  togglePage(false);
  paintProfile();
  $('results').innerHTML = '';
  $('message').textContent = '';
  $('search-query').value = '';
  $('search').value = '';
  $('filter').value = '';
  $('auth-form').reset();
  $('auth-message').textContent = '';
  renderLibrary();
  window.dispatchEvent(new Event('profile-session-change'));
}

function showAuth() {
  applyTheme();
  library = null;
  currentLogin = null;
  editMode = false;
  document.body.classList.remove('editing');
  lastQuery++;
  $('auth').hidden = false;
  $('app').hidden = true;
  $('profile').hidden = true;
  $('user-bar').hidden = true;
  $('profile-btn').setAttribute('aria-pressed', 'false');
  $('profile-btn').textContent = 'Edit profile';
  $('auth-form').reset();
  $('auth-message').textContent = '';
  window.dispatchEvent(new Event('profile-session-change'));
}

async function submitAuth(action) {
  const login = $('auth-login').value.trim();
  const password = $('auth-password').value;
  let ok;
  if (action === 'register') {
    ok = await auth.register(login, password);
  } else {
    ok = await auth.login(login, password);
  }
  if (ok) {
    $('auth-message').textContent = '';
    showApp(login);
  } else {
    $('auth-message').textContent = action === 'register'
      ? 'That username is already taken.'
      : 'Username or password is incorrect.';
  }
}
$('auth-form').addEventListener('submit', function (event) {
  event.preventDefault();
  submitAuth('login');
});
$('register-btn').addEventListener('click', function () {
  if ($('auth-form').reportValidity()) submitAuth('register');
});

$('logout-btn').addEventListener('click', function () {
  auth.logout();
  showAuth();
});

$('profile-btn').addEventListener('click', function () {
  togglePage(!editMode);
});
document.querySelector('.brand-link').addEventListener('click', function () {
  if (currentLogin && editMode) togglePage(false);
  window.scrollTo(0, 0);
});
$('avatar-input').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;
  $('profile-message').textContent = '';
  if (!file.type.startsWith('image/')) {
    $('profile-message').textContent = 'Please choose an image file';
    this.value = '';
    return;
  }
  const data = await readAvatar(file);
  if (!data) {
    $('profile-message').textContent = 'Could not open this image';
    this.value = '';
    return;
  }
  auth.setAvatar(currentLogin, data);
  paintProfile();
  $('profile-message').textContent = 'Photo updated';
  this.value = '';
});

$('avatar-remove').addEventListener('click', function () {
  auth.setAvatar(currentLogin, '');
  paintProfile();
  $('profile-message').textContent = 'Photo removed';
});

$('banner-input').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;
  const login = currentLogin;
  $('profile-message').textContent = '';
  try {
    const banner = await readBanner(file);
    if (!editMode || currentLogin !== login) return;
    auth.setBanner(login, banner);
    renderLibrary();
    $('profile-message').textContent = 'Banner updated';
  } catch (error) {
    $('profile-message').textContent = error.message || 'Could not save the banner.';
  } finally {
    this.value = '';
  }
});

$('banner-remove').addEventListener('click', function () {
  auth.setBanner(currentLogin, '');
  renderLibrary();
  $('profile-message').textContent = 'Banner removed';
});
$('login-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const login = $('new-login').value.trim();
  if (login === currentLogin) {
    $('profile-message').textContent = 'That is already your username';
    return;
  }
  const ok = await auth.changeLogin(currentLogin, login, $('login-password').value);
  if (!ok) {
    $('profile-message').textContent = 'That username is taken or the password is incorrect';
    return;
  }

  const theme = storage.load('theme:' + currentLogin);
  if (theme) {
    storage.save('theme:' + login, theme);
    storage.remove('theme:' + currentLogin);
  }
  openLibrary(login);
  renderLibrary();
  paintProfile();
  $('login-form').reset();
  $('profile-message').textContent = 'Username changed';
});
$('add-toggle').addEventListener('click', function () {
  if (!editMode) return;
  $('add-panel').hidden = !$('add-panel').hidden;
  if (!$('add-panel').hidden) $('search-query').focus();
});
$('details').addEventListener('close', renderLibrary);
$('details').addEventListener('click', function (event) {
  if (event.target === this) this.close();
});

$('search-form').addEventListener('submit', function (event) {
  event.preventDefault();
  runSearch();
});
$('search-query').addEventListener('input', function () {
  clearTimeout(timer);
  lastQuery++;
  timer = setTimeout(runSearch, 500);
});

$('search-type').addEventListener('change', runSearch);
$('search').addEventListener('input', renderList);
$('filter').addEventListener('change', renderLibrary);
document.querySelectorAll('[data-filter]').forEach(function (button) {
  button.addEventListener('click', function () {
    $('filter').value = button.dataset.filter;
    renderLibrary();
  });
});
const current = auth.getCurrent();
if (current) {
  showApp(current);
} else {
  showAuth();
}
