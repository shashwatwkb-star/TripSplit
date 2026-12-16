const routes = {
  Goa: { code: 'GOI', area: 'Candolim', flight: [6800, 8100, 10900], duration: ['5h 45m', '3h 35m', '1h 15m'], stops: ['1 stop', '1 stop', 'Non-stop'], stays: [2400, 3850, 6250], names: ['Coastal Grove Stay', 'Casa Nila Boutique', 'The Quiet Palm'], rating: ['4.1', '4.5', '4.8'] },
  Jaipur: { code: 'JAI', area: 'C-Scheme', flight: [6100, 7900, 10100], duration: ['4h 50m', '2h 45m', '1h 55m'], stops: ['1 stop', 'Non-stop', 'Non-stop'], stays: [2100, 3500, 5700], names: ['Pink City Guesthouse', 'Hawa Mahal House', 'The Amber Courtyard'], rating: ['4.0', '4.5', '4.8'] },
  Kochi: { code: 'COK', area: 'Fort Kochi', flight: [7900, 9200, 11700], duration: ['6h 10m', '4h 05m', '1h 50m'], stops: ['1 stop', '1 stop', 'Non-stop'], stays: [2200, 3700, 5900], names: ['Harbor Light Rooms', 'Pepper Tree House', 'The Malabar Retreat'], rating: ['4.2', '4.6', '4.8'] },
  Pune: { code: 'PNQ', area: 'Koregaon Park', flight: [5200, 7200, 9500], duration: ['3h 40m', '2h 10m', '1h 25m'], stops: ['1 stop', 'Non-stop', 'Non-stop'], stays: [2300, 3600, 5600], names: ['Garden Lane Stay', 'The Poona House', 'Riverside Studio Hotel'], rating: ['4.1', '4.5', '4.7'] },
};
const origins = { Bengaluru: 'BLR', Mumbai: 'BOM', Delhi: 'DEL', Hyderabad: 'HYD', Goa: 'GOI', Jaipur: 'JAI', Kochi: 'COK', Pune: 'PNQ' };
const cityTiers = { Bengaluru: 'Tier 1', Mumbai: 'Tier 1', Delhi: 'Tier 1', Hyderabad: 'Tier 1', Goa: 'Tier 2', Jaipur: 'Tier 2', Kochi: 'Tier 2', Pune: 'Tier 1' };
// Source: India_Airports_Airlines_Tier123_Flights_YearRound-v2.xlsx,
// Year_Round_Flight_Routes. Row numbers refer to Excel rows (including header row).
// Frequency cells contain a damaged range separator in the supplied workbook, so
// we intentionally show the source's schedule pattern and operators, not those counts.
const routeNetwork = {
  'Delhi|Pune': [{ airport: 'PNQ', airlines: 'IndiGo, Air India, Air India Express, Akasa Air, SpiceJet', pattern: 'Year-round · high frequency', row: 7 }],
  'Bengaluru|Pune': [{ airport: 'PNQ', airlines: 'IndiGo, Air India, Air India Express, Akasa Air, Star Air', pattern: 'Year-round · high frequency', row: 23 }],
  'Hyderabad|Pune': [{ airport: 'PNQ', airlines: 'IndiGo, Air India, Air India Express, Akasa Air', pattern: 'Year-round', row: 27 }],
  'Delhi|Jaipur': [{ airport: 'JAI', airlines: 'IndiGo, Air India, Air India Express, Alliance Air', pattern: 'Year-round · winter peak noted', row: 35 }],
  'Bengaluru|Kochi': [{ airport: 'COK', airlines: 'IndiGo, Air India, Air India Express, Akasa Air', pattern: 'Year-round', row: 86 }],
  'Bengaluru|Goa': [
    { airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India, Air India Express, Akasa Air, Fly91', pattern: 'Year-round · winter peak noted', row: 87 },
    { airport: 'GOI', area: 'South Goa (Dabolim)', airlines: 'IndiGo, Air India, Alliance Air', pattern: 'Year-round · winter peak noted', row: 88 },
  ],
  'Bengaluru|Jaipur': [{ airport: 'JAI', airlines: 'IndiGo, Air India, Air India Express', pattern: 'Year-round', row: 100 }],
  'Delhi|Kochi': [{ airport: 'COK', airlines: 'IndiGo, Air India, Air India Express', pattern: 'Year-round', row: 50 }],
  'Delhi|Goa': [
    { airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India, Air India Express, Akasa Air', pattern: 'Year-round · winter peak noted', row: 51 },
    { airport: 'GOI', area: 'South Goa (Dabolim)', airlines: 'IndiGo, Air India, SpiceJet', pattern: 'Year-round · winter peak noted', row: 52 },
  ],
  'Mumbai|Goa': [
    { airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India, Air India Express, Akasa Air, Fly91', pattern: 'Year-round · winter peak noted', row: 63 },
    { airport: 'GOI', area: 'South Goa (Dabolim)', airlines: 'IndiGo, Air India, SpiceJet', pattern: 'Year-round · winter peak noted', row: 64 },
  ],
  'Mumbai|Jaipur': [{ airport: 'JAI', airlines: 'IndiGo, Air India, Air India Express, SpiceJet', pattern: 'Year-round · winter peak noted', row: 65 }],
  'Mumbai|Kochi': [{ airport: 'COK', airlines: 'IndiGo, Air India, Air India Express, Akasa Air', pattern: 'Year-round', row: 66 }],
  'Hyderabad|Kochi': [{ airport: 'COK', airlines: 'IndiGo, Air India, Air India Express', pattern: 'Year-round', row: 110 }],
  'Hyderabad|Goa': [{ airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India Express, Akasa Air, Fly91', pattern: 'Year-round · winter peak noted', row: 111 }],
  'Hyderabad|Jaipur': [{ airport: 'JAI', airlines: 'IndiGo, Air India Express', pattern: 'Year-round', row: 112 }],
  'Jaipur|Goa': [{ airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India Express', pattern: 'Year-round · winter peak noted', row: 205 }],
  'Kochi|Goa': [{ airport: 'GOX', area: 'North Goa (Mopa)', airlines: 'IndiGo, Air India Express', pattern: 'Year-round', row: 218 }],
};
const templates = [
  { id: 'value', name: 'Value finder', badge: 'LOWEST SAMPLE TOTAL', carrier: 'Illustrative flight 1', cabin: 'Economy · return', bag: false, cancel: 'Stay non-refundable', checkin: '15:00', checkout: '11:00', features: ['Breakfast not included', 'Basic room'], symbol: '↘' },
  { id: 'balanced', name: 'Balanced pick', badge: 'BALANCED SAMPLE', carrier: 'Illustrative flight 2', cabin: 'Economy · return', bag: true, cancel: 'Free cancellation until 14 Jan', checkin: '14:00', checkout: '11:00', features: ['Breakfast included', 'Flexible stay'], symbol: '✦' },
  { id: 'comfort', name: 'Extra comfort', badge: 'SHORTEST SAMPLE TIME', carrier: 'Illustrative flight 3', cabin: 'Economy · return', bag: true, cancel: 'Free cancellation until 16 Jan', checkin: '14:00', checkout: '12:00', features: ['Breakfast included', 'Room upgrade'], symbol: '☼' },
];

const $ = (selector) => document.querySelector(selector);
const form = $('#trip-form');
const originSelect = $('#origin');
const destinationSelect = $('#destination');
const departInput = $('#depart');
const returnInput = $('#return');
const travelersInput = $('#travelers');
const budgetInput = $('#budget');
const selectedCompare = new Set();
let toastTimer;

function dateParts(value) {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.valueOf()) ? null : date;
}
function dateText(date) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(date);
}
function tripContext() {
  const start = dateParts(departInput.value);
  const end = dateParts(returnInput.value);
  const nights = start && end ? Math.ceil((end - start) / 86400000) : 0;
  return {
    origin: originSelect.value,
    destination: destinationSelect.value,
    travelers: Number(travelersInput.value),
    start, end, nights: Math.max(1, nights),
    datesValid: Boolean(start && end && end > start),
  };
}
function money(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}
function bundlesForTrip() {
  const trip = tripContext();
  const route = routes[trip.destination] || routes.Goa;
  return templates.map((template, index) => {
    const flightPerPerson = route.flight[index];
    const hotelPerNight = route.stays[index];
    const flights = flightPerPerson * trip.travelers;
    const stay = hotelPerNight * trip.nights;
    const total = flights + stay;
    return {
      ...template,
      flightPerPerson,
      flightTotal: flights,
      hotelPerNight,
      stayTotal: stay,
      total,
      perPerson: Math.ceil(total / trip.travelers),
      duration: route.duration[index],
      stops: route.stops[index],
      hotelName: route.names[index],
      hotelArea: route.area,
      rating: route.rating[index],
      originCode: origins[trip.origin] || 'BLR',
      destinationCode: route.code,
    };
  });
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function filteredBundles() {
  const maxBudget = Number(budgetInput.value) || Infinity;
  let list = bundlesForTrip().filter((bundle) => bundle.perPerson <= maxBudget);
  if ($('#direct-only').checked) list = list.filter((bundle) => bundle.stops === 'Non-stop');
  if ($('#baggage-only').checked) list = list.filter((bundle) => bundle.bag);
  if ($('#sort').value === 'price') list.sort((a, b) => a.total - b.total);
  if ($('#sort').value === 'duration') list.sort((a, b) => parseDuration(a.duration) - parseDuration(b.duration));
  if ($('#sort').value === 'balanced') list.sort((a, b) => ['balanced', 'value', 'comfort'].indexOf(a.id) - ['balanced', 'value', 'comfort'].indexOf(b.id));
  return list;
}
function parseDuration(value) {
  const [, h = '0', m = '0'] = value.match(/(?:(\d+)h)?\s*(?:(\d+)m)?/) || [];
  return Number(h) * 60 + Number(m);
}
function cardMarkup(bundle) {
  const trip = tripContext();
  const budget = Number(budgetInput.value) || bundle.perPerson;
  const fill = Math.min(100, bundle.perPerson / budget * 100);
  const isOver = bundle.perPerson > budget;
  const isSelected = selectedCompare.has(bundle.id);
  const recommend = bundle.id === 'balanced';
  const flightIcon = bundle.id === 'comfort' ? '✈' : bundle.id === 'value' ? '↗' : '✦';
  return `<article class="bundle-card ${recommend ? 'recommended' : ''}" data-id="${bundle.id}">
    <div class="bundle-col">
      <div class="bundle-top"><span class="bundle-symbol">${flightIcon}</span><span class="bundle-name">${bundle.name}</span><span class="tag">${bundle.badge}</span></div>
      <div class="flight-line"><div class="time-block"><strong>08:20</strong><small>${bundle.originCode}</small></div><div class="flight-duration"><span class="route-line"><span>◆</span></span>${bundle.duration}<small>${bundle.stops}</small></div><div class="time-block"><strong>14:05</strong><small>${bundle.destinationCode}</small></div></div>
      <div class="carrier"><span class="carrier-mark">${bundle.carrier.slice(-1)}</span>${bundle.carrier} · ${bundle.cabin}</div>
    </div>
    <div class="bundle-col">
      <div class="bundle-top"><span class="bundle-symbol">⌂</span><span class="bundle-name">Stay · ${trip.nights} nights</span></div>
      <div class="hotel-name">${bundle.hotelName} <span class="hotel-rating">★ ${bundle.rating}</span></div>
      <div class="hotel-location">${bundle.hotelArea} · sample property</div>
      <div class="stay-meta"><span class="mini-chip ${bundle.bag ? 'good' : ''}">${bundle.bag ? '15 kg checked bag' : 'Cabin bag only'}</span><span class="mini-chip ${bundle.id !== 'value' ? 'good' : ''}">${bundle.id === 'value' ? 'Non-refundable' : 'Flexible stay'}</span></div>
    </div>
    <div class="bundle-col">
      <div class="cost-label">ESTIMATED TOTAL · ${trip.travelers} ${trip.travelers === 1 ? 'TRAVELER' : 'TRAVELERS'}</div>
      <div class="total-price">${money(bundle.total)}</div>
      <div class="per-person">${money(bundle.perPerson)} per person</div>
      <div class="budget-track"><div class="budget-fill ${isOver ? 'over' : ''}" style="width:${fill}%"></div></div>
      <div class="budget-caption">${isOver ? '<strong>Over budget</strong>' : `<strong>${money(budget - bundle.perPerson)} under budget</strong>`} per person</div>
    </div>
    <div class="bundle-col bundle-actions">
      <button class="primary-button handoff-button" data-bundle="${bundle.id}">Review provider handoff <span>→</span></button>
      <button class="details-button detail-button" data-bundle="${bundle.id}">See cost breakdown</button>
      <label class="select-compare"><input type="checkbox" data-compare="${bundle.id}" ${isSelected ? 'checked' : ''} /> Compare option</label>
    </div>
  </article>`;
}
function updateSummary() {
  const trip = tripContext();
  const originName = trip.origin;
  const destinationName = trip.destination;
  $('#results-title').innerHTML = `${escapeHTML(originName)} <span class="heading-arrow">→</span> ${escapeHTML(destinationName)}`;
  const dateRange = trip.start && trip.end ? `${dateText(trip.start)}–${dateText(trip.end)}` : 'Choose your dates';
  $('#results-subtitle').textContent = `${dateRange} · ${trip.travelers} ${trip.travelers === 1 ? 'traveler' : 'travelers'} · ${trip.nights} nights`;
  $('#origin-code').textContent = `${originName}, India`;
  $('#destination-code').textContent = `${destinationName}, India`;
  $('#dates-hint').textContent = trip.datesValid ? `${trip.nights} ${trip.nights === 1 ? 'night' : 'nights'} · flexible dates` : 'Return date must be after departure';
  $('.travelers-field .field-hint').textContent = `1 room · ${trip.travelers} ${trip.travelers === 1 ? 'adult' : 'adults'}`;
  $('.search-button').disabled = !trip.datesValid;
}
function updateRouteReference() {
  const trip = tripContext();
  const entries = routeNetwork[`${trip.origin}|${trip.destination}`];
  const content = $('#route-reference-content');
  if (!entries) {
    content.innerHTML = '<p class="route-reference-empty">No matching directed city-pair row was found in this workbook. This does not confirm that flights are unavailable; the dashboard cards remain illustrative.</p>';
    return;
  }
  content.innerHTML = entries.map((entry) => `<article class="route-record">
    <div class="route-record-top"><strong>${escapeHTML(entry.area || trip.destination)} · ${escapeHTML(entry.airport)}</strong><span>${escapeHTML(cityTiers[trip.origin])} → ${escapeHTML(cityTiers[trip.destination])} · ${escapeHTML(entry.pattern)}</span></div>
    <div class="route-airlines"><span>Airlines listed</span><p>${escapeHTML(entry.airlines)}</p></div>
    <small>Workbook row ${entry.row} · route network reference only</small>
  </article>`).join('');
}
function updateInsight(list) {
  const trip = tripContext();
  const budget = Number(budgetInput.value) || 0;
  const best = bundlesForTrip().find((bundle) => bundle.id === 'balanced');
  if (!list.length) {
    $('#insight-text').textContent = 'No current demo bundle fits all selected filters. Adjust your budget or preferences to broaden the shortlist.';
    return;
  }
  const under = bundlesForTrip().filter((bundle) => bundle.perPerson <= budget).length;
  const balancedBag = best.bag ? 'with a checked bag included' : '';
  $('#insight-text').textContent = `${under} of 3 demo bundles fit your ${money(budget)} per-person budget. ${best.name} totals ${money(best.total)} for ${trip.travelers}; ${balancedBag || 'baggage terms vary by option'}.`;
}
function render() {
  updateSummary();
  updateRouteReference();
  const list = filteredBundles();
  $('#bundle-list').innerHTML = list.map(cardMarkup).join('');
  $('#bundle-list').classList.toggle('hidden', !list.length);
  $('#empty-state').classList.toggle('hidden', Boolean(list.length));
  $('#option-count').textContent = `${list.length} ${list.length === 1 ? 'option' : 'options'}`;
  updateInsight(list);
  // Hide selections that have left the visible shortlist.
  const visible = new Set(list.map((bundle) => bundle.id));
  for (const id of selectedCompare) if (!visible.has(id)) selectedCompare.delete(id);
  updateCompareBar();
}
function updateCompareBar() {
  const count = selectedCompare.size;
  $('#compare-bar').classList.toggle('hidden', count < 2);
  $('#compare-label').textContent = `${count} options selected`;
}
function openDetail(bundleId, handoff = false) {
  const bundle = bundlesForTrip().find((item) => item.id === bundleId);
  if (!bundle) return;
  const trip = tripContext();
  const dialog = $('#detail-dialog');
  const title = handoff ? 'Provider handoff preview' : `${bundle.name} · cost breakdown`;
  $('#dialog-content').innerHTML = `<p class="eyebrow">${handoff ? 'YOUR CHOICE, YOUR CHECKOUT' : 'HOW THIS ESTIMATE ADDS UP'}</p>
    <h3>${title}</h3>
    <p class="modal-lede">${handoff ? 'In a connected product, this is where you would review the matching provider listing before leaving TripSplit.' : 'A demo estimate for the full party. Flight price is per traveler; stay price is for one room.'}</p>
    <div class="modal-section"><h4>Trip estimate · ${escapeHTML(trip.origin)} → ${escapeHTML(trip.destination)}</h4>
      <div class="detail-row"><span>${bundle.carrier} · ${trip.travelers} × ${money(bundle.flightPerPerson)}</span><strong>${money(bundle.flightTotal)}</strong></div>
      <div class="detail-row"><span>${bundle.hotelName} · ${trip.nights} × ${money(bundle.hotelPerNight)} / night</span><strong>${money(bundle.stayTotal)}</strong></div>
      <div class="detail-row"><span>Displayed trip total</span><strong>${money(bundle.total)}</strong></div>
      <div class="detail-row"><span>Per traveler</span><strong>${money(bundle.perPerson)}</strong></div>
    </div>
    <div class="modal-section"><h4>Included assumptions</h4>
      <div class="detail-row"><span>Flight</span><strong>${bundle.stops} · ${bundle.duration} · ${bundle.bag ? '15 kg checked bag shown' : 'cabin bag only shown'}</strong></div>
      <div class="detail-row"><span>Stay</span><strong>${bundle.cancel}</strong></div>
      <div class="detail-row"><span>Not included</span><strong>Meals, ground transport, unlisted fees</strong></div>
    </div>
    <div class="handoff-callout"><span>ⓘ</span><span><strong>Sample data only.</strong> No live provider search, availability, or checkout is connected. This button does not book or redirect anywhere. Verify current prices and terms directly with a travel provider.</span></div>
    <button class="primary-button modal-ok" data-close style="margin-top:16px;padding:11px 16px">Got it</button>`;
  dialog.showModal();
}
function openCompare() {
  const selected = bundlesForTrip().filter((bundle) => selectedCompare.has(bundle.id));
  if (selected.length < 2) return;
  const trip = tripContext();
  const columns = selected.map((bundle) => `<th>${bundle.name}</th>`).join('');
  const rows = [
    ['Party trip total', (b) => money(b.total)],
    ['Per traveler', (b) => money(b.perPerson)],
    ['Flight / traveler', (b) => money(b.flightPerPerson)],
    ['Stay / night', (b) => money(b.hotelPerNight)],
    ['Flight time', (b) => b.duration],
    ['Stops', (b) => b.stops],
    ['Checked baggage', (b) => b.bag ? '15 kg included (demo)' : 'Cabin only (demo)'],
    ['Stay cancellation', (b) => b.cancel],
  ].map(([label, renderValue]) => `<tr><td>${label}</td>${selected.map((bundle) => `<td>${renderValue(bundle)}</td>`).join('')}</tr>`).join('');
  $('#compare-content').innerHTML = `<p class="eyebrow">SIDE-BY-SIDE</p><h3>Compare your shortlist</h3><p class="modal-lede">${escapeHTML(trip.origin)} to ${escapeHTML(trip.destination)} · demo estimates only</p><table class="compare-table"><thead><tr><th>Trip detail</th>${columns}</tr></thead><tbody>${rows}</tbody></table><div class="handoff-callout"><span>ⓘ</span><span>Demo listings are illustrative. Confirm prices, availability, and rules directly before booking.</span></div>`;
  $('#compare-dialog').showModal();
}
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!tripContext().datesValid) {
    returnInput.focus();
    showToast('Choose a return date after your departure.');
    return;
  }
  selectedCompare.clear();
  render();
  $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
for (const control of [originSelect, destinationSelect, departInput, returnInput, travelersInput, budgetInput, $('#direct-only'), $('#baggage-only'), $('#sort')]) {
  control.addEventListener('change', render);
  control.addEventListener('input', render);
}
$('#swap-route').addEventListener('click', () => {
  const from = originSelect.value;
  const to = destinationSelect.value;
  if ([...destinationSelect.options].some((option) => option.value === from)) destinationSelect.value = from;
  if ([...originSelect.options].some((option) => option.value === to)) originSelect.value = to;
  render();
});
$('#bundle-list').addEventListener('click', (event) => {
  const handoff = event.target.closest('.handoff-button');
  const details = event.target.closest('.detail-button');
  if (handoff) openDetail(handoff.dataset.bundle, true);
  if (details) openDetail(details.dataset.bundle, false);
});
$('#bundle-list').addEventListener('change', (event) => {
  const checkbox = event.target.closest('[data-compare]');
  if (!checkbox) return;
  checkbox.checked ? selectedCompare.add(checkbox.dataset.compare) : selectedCompare.delete(checkbox.dataset.compare);
  updateCompareBar();
});
$('#compare-button').addEventListener('click', openCompare);
$('#clear-compare').addEventListener('click', () => { selectedCompare.clear(); render(); });
$('#reset-filters').addEventListener('click', () => {
  budgetInput.value = '18000'; $('#direct-only').checked = false; $('#baggage-only').checked = false; render();
});
$('#share-button').addEventListener('click', async () => {
  const trip = tripContext();
  const text = `TripSplit demo shortlist: ${trip.origin} to ${trip.destination}, ${trip.travelers} traveler(s), ${trip.nights} nights. Sample estimates only—not live prices.`;
  try {
    if (navigator.share) await navigator.share({ title: 'TripSplit shortlist', text });
    else if (navigator.clipboard) { await navigator.clipboard.writeText(text); showToast('Shortlist summary copied.'); }
    else showToast('Share is unavailable in this browser.');
  } catch (error) {
    if (error.name !== 'AbortError') showToast('Could not share from this browser.');
  }
});
$('#insight-info').addEventListener('click', () => showToast('Insight is calculated from this screen’s demo data and your selected budget.'));
document.addEventListener('click', (event) => {
  if (event.target.closest('[data-close]')) event.target.closest('dialog')?.close();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}
render();
