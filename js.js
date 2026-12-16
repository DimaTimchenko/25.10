const OMDB_KEY = 'e0d9d715';
const TYPE_NAMES = { game: 'Game', film: 'Film', series: 'Series', music: 'Music' };
const STATUS_NAMES = { plan: 'Planned', now: 'In progress', done: 'Completed', drop: 'Dropped' };
const STARS = ['No rating', '★', '★★', '★★★', '★★★★', '★★★★★'];

class Media {
  constructor(title, year, type, cover) {
    this.title = title;
    this.year = year;
    this.type = type;
    this.cover = cover;
  }
}

class Game extends Media {
  constructor(title, year, cover) {
    super(title, year, 'game', cover);
  }
}

class Film extends Media {
  constructor(title, year, cover) {
    super(title, year, 'film', cover);
  }
}

class Series extends Media {
  constructor(title, year, cover) {
    super(title, year, 'series', cover);
  }
}

class Album extends Media {
  constructor(title, year, cover) {
    super(title, year, 'music', cover);
  }
}

function createMedia(type, title, year, cover) {
  if (type === 'game') return new Game(title, year, cover);
  if (type === 'film') return new Film(title, year, cover);
  if (type === 'series') return new Series(title, year, cover);
  return new Album(title, year, cover);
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

function entryFromData(d) {
  const entry = new Entry(createMedia(d.type, d.title, d.year, d.cover || ''), d.date);
  entry.like = d.like;
  entry.stars = d.stars;
  entry.text = d.text;
  entry.status = d.status;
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
  constructor(login, salt, hash, avatar) {
    this.login = login;
    this.salt = salt;
    this.hash = hash;
    this.avatar = avatar || '';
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
    return Array.from(bytes).map(function (b) {
      return b.toString(16).padStart(2, '0');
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
    users[newLogin] = new User(newLogin, user.salt, user.hash, user.avatar);
    delete users[oldLogin];
    this.storage.save('users', users);
    const entries = this.storage.load('entries:' + oldLogin);
    if (entries) {
      this.storage.save('entries:' + newLogin, entries);
      this.storage.remove('entries:' + oldLogin);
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
    this.storage.save(this.key, this.entries.map(function (e) {
      return e.toData();
    }));
  }
  has(media) {
    return this.entries.some(function (e) {
      return e.media.title === media.title && e.media.type === media.type && e.media.year === media.year;
    });
  }
  add(entry) {
    this.entries.push(entry);
    this.save();
  }
  remove(entry) {
    const i = this.entries.indexOf(entry);
    if (i !== -1) this.entries.splice(i, 1);
    this.save();
  }
  find(text, type) {
    return this.entries.filter(function (e) {
      const okText = e.media.title.toLowerCase().includes(text.toLowerCase());
      const okType = type === '' || e.media.type === type;
      return okText && okType;
    });
  }
}

class ApiClient {
  async search(type, query) {
    const q = encodeURIComponent(query);
    if (type === 'game') return this.searchGames(q);
    if (type === 'series') return this.searchSeries(q);
    if (type === 'film') return this.searchFilms(q);
    return this.searchMusic(q);
  }

  async searchGames(q) {
    const data = await this.getJson('https://www.cheapshark.com/api/1.0/games?limit=10&title=' + q);
    return data.map(function (g) {
      return createMedia('game', g.external, 0, g.thumb || '');
    });
  }

  async searchFilms(q) {
    const data = await this.getJson('https://www.omdbapi.com/?apikey=' + OMDB_KEY + '&type=movie&s=' + q);
    if (data.Response === 'False') return [];
    return data.Search.map(function (f) {
      const year = Number(f.Year.slice(0, 4)) || 0;
      const cover = f.Poster && f.Poster !== 'N/A' ? f.Poster : '';
      return createMedia('film', f.Title, year, cover);
    });
  }

  async searchSeries(q) {
    const data = await this.getJson('https://api.tvmaze.com/search/shows?q=' + q);
    return data.slice(0, 10).map(function (item) {
      const show = item.show;
      const year = show.premiered ? Number(show.premiered.slice(0, 4)) : 0;
      const cover = show.image ? show.image.medium : '';
      return createMedia('series', show.name, year, cover);
    });
  }

  async searchMusic(q) {
    const data = await this.getJson('https://itunes.apple.com/search?term=' + q + '&entity=album&limit=10');
    return data.results.map(function (r) {
      const year = r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : 0;
      const cover = (r.artworkUrl100 || '').replace('100x100', '300x300');
      return createMedia('music', r.collectionName + ' — ' + r.artistName, year, cover);
    });
  }

  async getJson(url) {
    const response = await fetch(url);
    return response.json();
  }
}

const storage = new AppStorage();
const auth = new AuthService(storage);
const api = new ApiClient();
let library = null;
let currentLogin = null;
let timer = null;
let lastQuery = 0;

function $(id) {
  return document.getElementById(id);
}

function make(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

function makePoster(media) {
  const poster = make('div', 'poster');
  if (media.cover) {
    const img = make('img');
    img.alt = media.title;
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
}

function readAvatar(file) {
  return new Promise(function (resolve) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
      const size = 160;
      const canvas = make('canvas');
      canvas.width = size;
      canvas.height = size;
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.src = url;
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

function fillGrid(grid, entries) {
  grid.classList.toggle('empty', entries.length === 0);
  if (entries.length === 0) {
    grid.textContent = 'Nothing here yet';
    return;
  }
  grid.replaceChildren(...entries.map(function (entry) {
    const li = make('li', 'tile');
    li.title = entry.media.title;
    li.append(makePoster(entry.media));
    li.addEventListener('click', function () {
      openDetails(entry);
    });
    return li;
  }));
}

function renderList() {
  const found = library.find($('search').value, $('filter').value);
  fillGrid($('list'), found.reverse());
}

function renderLibrary() {
  const newest = library.entries.slice().reverse();
  const favorites = newest.filter(function (e) {
    return e.like;
  });
  const banner = favorites.concat(newest).find(function (e) {
    return e.media.cover;
  });
  $('banner').style.setProperty('--cover', banner ? 'url("' + banner.media.cover + '")' : 'none');
  $('hero-stats').textContent = newest.length + ' entries · ' + favorites.length + ' favorites';
  fillGrid($('favorites'), favorites.slice(0, 6));
  fillGrid($('recent'), newest.slice(0, 6));
  renderList();
}

function openDetails(entry) {
  const dialog = $('details');
  const body = make('div', 'body');
  const controls = make('div', 'controls');

  controls.append(makeSelect(STARS, entry.stars, function (v) {
    entry.stars = Number(v);
    library.save();
  }));
  controls.append(makeSelect(STATUS_NAMES, entry.status, function (v) {
    entry.status = v;
    library.save();
  }));

  const likeLabel = make('label');
  const like = make('input');
  like.type = 'checkbox';
  like.checked = entry.like;
  like.addEventListener('change', function () {
    entry.like = like.checked;
    library.save();
  });
  likeLabel.append(like, ' Favorite');
  controls.append(likeLabel);

  const text = make('textarea');
  text.placeholder = 'Review';
  text.value = entry.text;
  text.addEventListener('input', function () {
    entry.text = text.value;
    library.save();
  });

  const actions = make('div', 'actions');
  const del = make('button', 'danger', 'Delete');
  del.addEventListener('click', function () {
    library.remove(entry);
    dialog.close();
  });
  const close = make('button', '', 'Close');
  close.addEventListener('click', function () {
    dialog.close();
  });
  actions.append(del, close);

  body.append(make('b', '', entry.media.title), make('span', '', mediaInfo(entry.media)), controls, text, actions);
  const sheet = make('div', 'sheet');
  sheet.append(makePoster(entry.media), body);
  dialog.replaceChildren(sheet);
  dialog.showModal();
}

async function runSearch() {
  const query = $('search-query').value.trim();
  if (query.length < 2) {
    $('results').innerHTML = '';
    $('message').textContent = '';
    return;
  }

  const id = ++lastQuery;
  $('message').textContent = 'Searching...';

  const found = await api.search($('search-type').value, query);
  if (id !== lastQuery || !library) return;
  $('message').textContent = found.length ? '' : 'No results';
  showResults(found);
}

function togglePage(showProfile) {
  $('profile').hidden = !showProfile;
  $('app').hidden = showProfile;
  $('profile-btn').textContent = showProfile ? 'Back' : 'Profile';
  $('profile-message').textContent = '';
  $('login-form').reset();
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
  renderLibrary();
}

function showAuth() {
  library = null;
  currentLogin = null;
  lastQuery++;
  $('auth').hidden = false;
  $('app').hidden = true;
  $('profile').hidden = true;
  $('user-bar').hidden = true;
  $('auth-form').reset();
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
  if (ok) showApp(login);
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
  togglePage($('profile').hidden);
});

$('avatar-input').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;
  const data = await readAvatar(file);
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

$('login-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const login = $('new-login').value.trim();
  const ok = await auth.changeLogin(currentLogin, login, $('login-password').value);
  if (!ok) return;
  openLibrary(login);
  renderLibrary();
  paintProfile();
  $('login-form').reset();
  $('profile-message').textContent = 'Username changed';
});

$('add-toggle').addEventListener('click', function () {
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
  timer = setTimeout(runSearch, 500);
});

$('search-type').addEventListener('change', runSearch);
$('search').addEventListener('input', renderList);
$('filter').addEventListener('change', renderList);

const current = auth.getCurrent();
if (current) {
  showApp(current);
} else {
  showAuth();
}