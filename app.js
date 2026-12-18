'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const STORAGE_KEY = 'parkside-demo-v1';
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = localDate();
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
const minutes = time => Number(time.split(':')[0]) * 60 + Number(time.split(':')[1]);
const hours = (start, end) => (minutes(end) - minutes(start)) / 60;
const timeLabel = time => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
};
const dateLabel = date => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const uid = () => crypto.randomUUID();
const mobileValid = value => /^\+?[0-9 ()-]{7,20}$/.test(value) && value.replace(/\D/g, '').length >= 7;
let toastTimer;
let selectedSpace = null;
let filters = { location: '', date: today, start: '10:00', end: '18:00' };
let state = { profile: null, listings: [], bookings: [] };
let storageReady = true;

function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 5500);
}

function isListing(value) {
  return value && ['id', 'name', 'mobile', 'apartment', 'area', 'date', 'start', 'end'].every(key => typeof value[key] === 'string') &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date) && /^\d{2}:\d{2}$/.test(value.start) && /^\d{2}:\d{2}$/.test(value.end) &&
    Number.isFinite(value.rate) && value.rate > 0 && hours(value.start, value.end) > 0 &&
    Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90 && Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180;
}

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.listings) || !parsed.listings.every(isListing) ||
      !Array.isArray(parsed.bookings) || !parsed.bookings.every(booking => booking && typeof booking.id === 'string' &&
        isListing(booking.space) && typeof booking.customerName === 'string' && typeof booking.customerMobile === 'string' &&
        typeof booking.date === 'string' && typeof booking.start === 'string' && typeof booking.end === 'string' &&
        Number.isFinite(booking.total) && booking.total > 0) ||
      (parsed.profile !== null && (!parsed.profile || typeof parsed.profile.name !== 'string' || typeof parsed.profile.mobile !== 'string'))) {
      throw new Error('Invalid saved demo data');
    }
    state = { profile: null, listings: parsed.listings, bookings: parsed.bookings };
  }
} catch (error) {
  storageReady = false;
  notify('Saved demo data could not be loaded. Existing data was not overwritten. Allow browser storage or clear the Parkside demo data to save changes.');
  console.error('Parkside storage could not be read:', error);
}

function persist(nextState) {
  if (!storageReady) {
    notify('Saving is unavailable. Allow browser storage or clear the invalid Parkside demo data, then reload.');
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...nextState, profile: null }));
    state = nextState;
    return true;
  } catch (error) {
    notify('Could not save your changes. Check browser storage permissions and available space.');
    console.error('Parkside storage could not be written:', error);
    return false;
  }
}

const demoSpaces = [
  { id: 'demo-greenview', name: 'Riya', apartment: 'Greenview Apartments', area: 'Indiranagar, Bengaluru', mobile: '+91 00000 00001', latitude: 12.9784, longitude: 77.6408, rate: 30, covered: true, start: '09:00', end: '20:00' },
  { id: 'demo-palm', name: 'Arjun', apartment: 'Palm Meadows Residency', area: 'Koramangala, Bengaluru', mobile: '+91 00000 00002', latitude: 12.9352, longitude: 77.6245, rate: 45, covered: true, start: '10:00', end: '18:00' },
  { id: 'demo-sunrise', name: 'Sneha', apartment: 'Sunrise Heights', area: 'HSR Layout, Bengaluru', mobile: '+91 00000 00003', latitude: 12.9116, longitude: 77.6389, rate: 25, covered: false, start: '08:00', end: '21:00' },
].map(space => ({ ...space, date: today, demo: true }));

function allSpaces() { return [...state.listings, ...demoSpaces]; }

const sameMobile = (left, right) => left.replace(/\D/g, '') === right.replace(/\D/g, '');
const myBookings = () => state.profile ? state.bookings.filter(booking => sameMobile(booking.customerMobile, state.profile.mobile)) : [];
const myListings = () => state.profile ? state.listings.filter(space => sameMobile(space.mobile, state.profile.mobile)) : [];

function overlapsBooking(booking, date, start, end) {
  return booking.date === date && start < booking.end && end > booking.start;
}

function customerHasConflict(mobile, date, start, end) {
  const digits = mobile.replace(/\D/g, '');
  return state.bookings.some(booking => booking.customerMobile.replace(/\D/g, '') === digits &&
    overlapsBooking(booking, date, start, end));
}

const CUSTOMER_CONFLICT_MESSAGE = 'This mobile number already has a reservation during these hours. Choose a non-overlapping time or cancel the existing reservation in My bookings.';

function isAvailable(space, date, start, end) {
  return space.date === date && start >= space.start && end <= space.end &&
    !state.bookings.some(booking => booking.space.id === space.id && overlapsBooking(booking, date, start, end));
}

function renderSpaces() {
  const maxPrice = Number($('#max-price').value) || Infinity;
  let spaces = allSpaces().filter(space => `${space.apartment} ${space.area}`.toLowerCase().includes(filters.location.toLowerCase()) &&
    space.rate <= maxPrice && isAvailable(space, filters.date, filters.start, filters.end));
  const sort = $('#sort').value;
  if (sort === 'price-low') spaces.sort((a, b) => a.rate - b.rate);
  if (sort === 'price-high') spaces.sort((a, b) => b.rate - a.rate);
  $('#results-description').textContent = `${spaces.length} ${spaces.length === 1 ? 'space' : 'spaces'} available · ${dateLabel(filters.date)} · ${hours(filters.start, filters.end)} hours`;
  $('#spaces').innerHTML = spaces.length ? spaces.map((space, index) => `
    <article class="space-card">
      <div class="space-art tone-${index % 3}" aria-hidden="true">
        <div class="building">${'<i></i>'.repeat(12)}<i class="entrance"></i></div><div class="art-tree"></div><div class="art-tree second"></div>
        <span class="spot-badge">Available for your hours</span><span class="photo-note">${space.demo ? 'Sample space · Illustration' : 'Apartment illustration'}</span>
      </div>
      <div class="card-body">
        <div class="card-title-row"><div><h3>${escapeHTML(space.apartment)}</h3><p class="area">⌖ ${escapeHTML(space.area)}</p></div><span class="spot-icon" aria-hidden="true">P</span></div>
        <div class="amenities"><span class="amenity">${space.covered ? '⌂ Covered' : '☀ Open-air'}</span><span class="amenity">▱ Car parking</span><span class="amenity">Hosted by ${escapeHTML(space.name)}</span></div>
        <div class="availability"><span aria-hidden="true">◷</span> ${timeLabel(space.start)} <span>—</span> ${timeLabel(space.end)}</div>
        <div class="card-bottom"><div><span class="price">${money(space.rate)}<small> / hour</small></span><span class="total">${money(space.rate * hours(filters.start, filters.end))} for your stay</span></div><button class="book-button" data-book="${escapeHTML(space.id)}">Book space <span>↗</span></button></div>
      </div>
    </article>`).join('') : '<div class="empty-state"><h3>No spots for this plan just yet.</h3><p>Try a different area, date, time or price. Sample spaces are available today in Bengaluru.</p><button class="primary-button" id="reset-search">Reset search ↗</button></div>';
}

function renderProfile() {
  $('#profile-label').textContent = state.profile ? state.profile.name.split(' ')[0] : 'Log in';
  $('#avatar').textContent = state.profile ? state.profile.name.charAt(0).toUpperCase() : '↗';
  $('#profile-button').setAttribute('aria-label', state.profile ? `Logged in as ${state.profile.name}` : 'Log in');
  $('#booking-count').textContent = myBookings().length;
  $('#logout-button').hidden = !state.profile;
  document.body.classList.toggle('logged-out', !state.profile);
}

function showView(name) {
  if (!state.profile && name !== 'login') {
    openLogin();
    return;
  }
  if (name !== 'login') {
    $('#login-form').elements.aadhaar.value = '';
  }
  for (const view of ['explore', 'bookings', 'listings', 'login']) {
    $(`#${view}-view`).hidden = view !== name;
    const navItem = $(`nav [data-view="${view}"]`);
    if (navItem) {
      navItem.classList.toggle('active', view === name);
      if (view === name) navItem.setAttribute('aria-current', 'page');
      else navItem.removeAttribute('aria-current');
    }
  }
  $('#page-label').textContent = { explore: 'Find a space', bookings: 'My bookings', listings: 'My listings', login: 'Log in' }[name];
  if (name === 'bookings') renderBookings();
  if (name === 'listings') renderListings();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderBookings() {
  const bookings = myBookings();
  $('#bookings-list').innerHTML = bookings.length ? bookings.map(booking => `
    <article class="record"><div><div class="eyebrow muted">${booking.space.demo ? 'SAMPLE SPACE · DEMO RESERVATION' : 'LOCAL DEMO RESERVATION'}</div><h3>${escapeHTML(booking.space.apartment)}</h3>
    <p>${escapeHTML(booking.space.area)}<br>${dateLabel(booking.date)} · ${timeLabel(booking.start)} – ${timeLabel(booking.end)}</p>
    <p>Parker: ${escapeHTML(booking.space.name)} · ${escapeHTML(booking.space.mobile)}${booking.space.demo ? ' (sample number, do not call)' : ''}<br>Customer: ${escapeHTML(booking.customerName)} · ${escapeHTML(booking.customerMobile)}</p>
    <p>Coordinates: ${booking.space.latitude}, ${booking.space.longitude}</p></div><div class="record-actions"><strong>${money(booking.total)}</strong><button class="cancel-button" data-cancel="${escapeHTML(booking.id)}">Cancel reservation</button></div></article>`).join('') :
    '<div class="empty-state"><h3>Your next stop is still out there.</h3><p>Find a space you like and your demo booking will appear here.</p><button class="primary-button" data-view="explore">Find a space ↗</button></div>';
}

function renderListings() {
  const listings = myListings();
  $('#listings-list').innerHTML = listings.length ? listings.map(space => `
    <article class="record"><div><div class="eyebrow muted">YOUR SHARED SPACE · LOCAL DEMO</div><h3>${escapeHTML(space.apartment)}</h3><p>${escapeHTML(space.area)}<br>${dateLabel(space.date)} · ${timeLabel(space.start)} – ${timeLabel(space.end)}<br>Parker: ${escapeHTML(space.name)} · ${escapeHTML(space.mobile)}<br>Coordinates: ${space.latitude}, ${space.longitude}</p></div><div class="record-actions"><strong>${money(space.rate)} / hour</strong><span class="amenity">${space.covered ? 'Covered' : 'Open-air'} parking</span></div></article>`).join('') :
    '<div class="empty-state"><h3>Got a little room to spare?</h3><p>List your apartment parking space and set a price that works for you.</p><button class="primary-button" data-action="list">Share your first space +</button></div>';
}

function openLogin() {
  const form = $('#login-form');
  form.elements.name.value = state.profile?.name || '';
  form.elements.mobile.value = state.profile?.mobile || '';
  form.elements.aadhaar.value = '';
  $('.form-error', form).textContent = '';
  showView('login');
  $('#login-heading').focus();
}

function openListing() {
  if (!state.profile) { openLogin(); return; }
  const form = $('#listing-form');
  form.elements.name.value = state.profile?.name || '';
  form.elements.mobile.value = state.profile?.mobile || '';
  form.elements.mobile.readOnly = true;
  $('.form-error', form).textContent = '';
  $('#listing-dialog').showModal();
}

function startBooking(id) {
  selectedSpace = allSpaces().find(space => space.id === id);
  if (!selectedSpace) return;
  if (!state.profile) {
    openLogin();
    return;
  }
  const customerConflict = customerHasConflict(state.profile.mobile, filters.date, filters.start, filters.end);
  $('#booking-error').textContent = customerConflict ? CUSTOMER_CONFLICT_MESSAGE : '';
  $('#confirm-booking').disabled = customerConflict;
  const details = [
    ['Apartment', selectedSpace.apartment],
    ['Date', dateLabel(filters.date)],
    ['Your hours', `${timeLabel(filters.start)} – ${timeLabel(filters.end)}`],
    ['Customer', state.profile.name],
    ['Mobile', state.profile.mobile],
    ['Rate', `${money(selectedSpace.rate)} × ${hours(filters.start, filters.end)} hours`],
  ];
  $('#booking-summary').innerHTML = details.map(([label, value]) => `<div class="booking-detail"><span>${label}</span><strong>${escapeHTML(value)}</strong></div>`).join('') +
    `<div class="booking-detail booking-total"><span>Total</span><strong>${money(selectedSpace.rate * hours(filters.start, filters.end))}</strong></div>`;
  $('#booking-dialog').showModal();
}

function applySearch(event) {
  event?.preventDefault();
  if (!state.profile) { openLogin(); return; }
  const date = $('#search-date').value;
  const start = $('#search-start').value;
  const end = $('#search-end').value;
  if (!date || date < localDate() || !start || !end || end <= start) {
    $('#search-error').textContent = 'Choose today or a future date, with an end time after the start time. Overnight parking is not supported.';
    return;
  }
  $('#search-error').textContent = '';
  filters = { location: $('#location').value.trim(), date, start, end };
  renderSpaces();
}

$('#search-date').min = today;
$('#search-date').value = today;
$('#listing-date').min = today;
$('#listing-date').value = today;
$('#search-form').addEventListener('submit', applySearch);
$('#max-price').addEventListener('change', renderSpaces);
$('#sort').addEventListener('change', renderSpaces);
$('#profile-button').addEventListener('click', () => { if (!state.profile) openLogin(); });
$('#logout-button').addEventListener('click', () => {
  state.profile = null;
  selectedSpace = null;
  document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
  $('#login-form').reset();
  $('#listing-form').reset();
  $('#listing-date').value = today;
  $('#search-form').reset();
  $('#search-date').value = today;
  $('#max-price').value = '';
  $('#sort').value = 'recommended';
  filters = { location: '', date: today, start: '10:00', end: '18:00' };
  for (const selector of ['#spaces', '#bookings-list', '#listings-list', '#booking-summary']) $(selector).replaceChildren();
  renderProfile();
  openLogin();
  notify('You have logged out. Enter your details to log in again.');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.view) showView(button.dataset.view);
  if (button.dataset.action === 'list') openListing();
  if (button.dataset.action === 'how') $('#how-dialog').showModal();
  if (button.hasAttribute('data-close')) button.closest('dialog').close();
  if (button.dataset.book) startBooking(button.dataset.book);
  if (button.dataset.cancel) {
    if (!state.profile) { openLogin(); return; }
    if (!myBookings().some(booking => booking.id === button.dataset.cancel)) {
      notify('Only your own reservations can be cancelled.');
      return;
    }
    if (!persist({ ...state, bookings: state.bookings.filter(booking => booking.id !== button.dataset.cancel) })) return;
    renderBookings();
    renderSpaces();
    renderProfile();
    notify('Reservation cancelled. The space is available again.');
  }
  if (button.id === 'reset-search') {
    $('#location').value = '';
    $('#search-date').value = today;
    $('#search-start').value = '10:00';
    $('#search-end').value = '18:00';
    $('#max-price').value = '';
    $('#sort').value = 'recommended';
    applySearch();
  }
});

$('#login-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = form.elements.name.value.trim();
  const mobile = form.elements.mobile.value.trim();
  if (!name || !mobileValid(mobile)) {
    $('.form-error', form).textContent = 'Enter your name and a valid mobile number (7–15 digits).';
    return;
  }
  if (mobile.replace(/\D/g, '').length > 15) {
    $('.form-error', form).textContent = 'Mobile numbers can contain at most 15 digits.';
    return;
  }
  if (!/^[0-9]{12}$/.test(form.elements.aadhaar.value)) {
    $('.form-error', form).textContent = 'Enter exactly 12 sample digits for the Aadhaar number.';
    return;
  }
  form.elements.aadhaar.value = '';
  if (!persist({ ...state, profile: { name, mobile } })) return;
  renderProfile();
  renderSpaces();
  showView('explore');
  notify('You’re logged in. You’re ready to find a space.');
});

$('#listing-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.profile) { openLogin(); return; }
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  for (const key of ['name', 'mobile', 'apartment', 'area']) data[key] = data[key].trim();
  data.mobile = state.profile.mobile;
  if (!data.name || !data.apartment || !data.area || !mobileValid(data.mobile) || data.mobile.replace(/\D/g, '').length > 15) {
    $('.form-error', form).textContent = 'Complete your name, apartment and area, and provide a mobile number with 7–15 digits.';
    return;
  }
  if (data.date < localDate() || data.end <= data.start) {
    $('.form-error', form).textContent = 'Choose today or a future date. The end time must be after the start time; overnight listings are not supported.';
    return;
  }
  const listing = { ...data, id: uid(), rate: Number(data.rate), latitude: Number(data.latitude), longitude: Number(data.longitude), covered: form.elements.covered.checked };
  if (!isListing(listing)) {
    $('.form-error', form).textContent = 'Check your hourly rate, coordinates and available hours.';
    return;
  }
  if (!persist({ ...state, listings: [listing, ...state.listings] })) return;
  $('#listing-dialog').close();
  form.reset();
  $('#listing-date').value = today;
  renderSpaces();
  showView('listings');
  notify('Your space is listed on this browser. Welcome aboard, Parker!');
});

$('#confirm-booking').addEventListener('click', () => {
  if (!selectedSpace || !state.profile) return;
  if (customerHasConflict(state.profile.mobile, filters.date, filters.start, filters.end)) {
    $('#booking-error').textContent = CUSTOMER_CONFLICT_MESSAGE;
    $('#confirm-booking').disabled = true;
    return;
  }
  if (filters.date < localDate() || !isAvailable(selectedSpace, filters.date, filters.start, filters.end)) {
    $('#booking-error').textContent = 'This space is no longer available for these hours. Please choose another space or time.';
    return;
  }
  const booking = {
    id: uid(), space: { ...selectedSpace }, date: filters.date, start: filters.start, end: filters.end,
    customerName: state.profile.name, customerMobile: state.profile.mobile,
    total: selectedSpace.rate * hours(filters.start, filters.end),
  };
  if (!persist({ ...state, bookings: [booking, ...state.bookings] })) return;
  $('#booking-dialog').close();
  selectedSpace = null;
  renderSpaces();
  renderProfile();
  showView('bookings');
  notify('Demo reservation saved! Your Parker’s details are below.');
});

window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY) {
    // Reload instead of booking against a stale copy of another tab's reservations.
    window.location.reload();
  }
});

renderProfile();
openLogin();
