(function () {
  'use strict';

  const API_BASE = (window.TRIPSPLIT_API_BASE_URL || '').replace(/\/$/, '');
  const INDIA = window.TRIPSPLIT_INDIA;
  const DEFAULT_CENTER = [78.9629, 21.5937];
  const DEFAULT_ZOOM = 4.35;
  const INDIA_MAX_BOUNDS = [[63.0, 2.5], [102.0, 40.5]];

  const MAP_STYLES = {
    dark: 'https://tiles.openfreemap.org/styles/dark',
    light: 'https://tiles.openfreemap.org/styles/positron',
    rasterFallback: {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors',
        },
      },
      layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm' }],
    },
  };

  const $ = (selector) => document.querySelector(selector);
  const state = {
    flights: [],
    selectedIcao: null,
    lastSnapshotAt: null,
    sourceLabel: 'India ADS-B',
    pollTimer: null,
    freshnessTimer: null,
    toastTimer: null,
    usingRasterFallback: false,
    mapReady: false,
  };

  let map = null;

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    ));
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
  }

  // Fixed: Return plain { width, height, data: Uint8Array } required by MapLibre GL v4 addImage()
  function createPlaneImageData() {
    const size = 44;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(22, 3);
    ctx.lineTo(25.5, 14.8);
    ctx.lineTo(39.5, 23.5);
    ctx.lineTo(39.5, 27.5);
    ctx.lineTo(25.5, 23.6);
    ctx.lineTo(24.7, 34);
    ctx.lineTo(30.2, 38.5);
    ctx.lineTo(30.2, 41.2);
    ctx.lineTo(22, 38.5);
    ctx.lineTo(13.8, 41.2);
    ctx.lineTo(13.8, 38.5);
    ctx.lineTo(19.3, 34);
    ctx.lineTo(18.5, 23.6);
    ctx.lineTo(4.5, 27.5);
    ctx.lineTo(4.5, 23.5);
    ctx.lineTo(18.5, 14.8);
    ctx.closePath();
    ctx.fill();

    const imgData = ctx.getImageData(0, 0, size, size);
    return {
      width: size,
      height: size,
      data: new Uint8Array(imgData.data.buffer),
    };
  }

  function buildArcCoordinates(origin, dest, steps = 28) {
    const coords = [];
    const midLat = (origin.lat + dest.lat) / 2;
    const midLon = (origin.lon + dest.lon) / 2;
    const dist = Math.hypot(dest.lon - origin.lon, dest.lat - origin.lat);
    const curveOffset = Math.min(2.8, dist * 0.14);
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const omt = 1 - t;
      const lat = omt * omt * origin.lat + 2 * omt * t * (midLat + curveOffset) + t * t * dest.lat;
      const lon = omt * omt * origin.lon + 2 * omt * t * midLon + t * t * dest.lon;
      coords.push([lon, lat]);
    }
    return coords;
  }

  // Project a point along a bearing (degrees) and distance (km)
  function projectDestination(lat, lon, bearingDeg, distanceKm) {
    const R = 6371;
    const brng = (bearingDeg * Math.PI) / 180;
    const lat1 = (lat * Math.PI) / 180;
    const lon1 = (lon * Math.PI) / 180;
    const dR = distanceKm / R;

    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(dR) + Math.cos(lat1) * Math.sin(dR) * Math.cos(brng)
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(brng) * Math.sin(dR) * Math.cos(lat1),
        Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2)
      );

    return {
      lat: (lat2 * 180) / Math.PI,
      lon: (lon2 * 180) / Math.PI,
    };
  }

  // Find the best matching Indian destination airport aligned with the aircraft's heading
  function inferDestinationAirport(flight) {
    const track = Number(flight.track || 0);
    let bestAirport = null;
    let bestScore = Infinity;

    for (const airport of INDIA.INDIA_AIRPORTS) {
      const distKm = INDIA.haversineKm(flight.lat, flight.lon, airport.lat, airport.lon);
      if (distKm < 35 || distKm > 2200) continue;

      const y = Math.sin(((airport.lon - flight.lon) * Math.PI) / 180) * Math.cos((airport.lat * Math.PI) / 180);
      const x =
        Math.cos((flight.lat * Math.PI) / 180) * Math.sin((airport.lat * Math.PI) / 180) -
        Math.sin((flight.lat * Math.PI) / 180) *
          Math.cos((airport.lat * Math.PI) / 180) *
          Math.cos(((airport.lon - flight.lon) * Math.PI) / 180);
      const bearing = (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
      const angleDiff = Math.abs(((bearing - track + 540) % 360) - 180);

      if (angleDiff <= 28) {
        const score = angleDiff * 12 + distKm * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestAirport = airport;
        }
      }
    }
    return bestAirport;
  }

  // Build GeoJSON ONLY for the currently selected flight's path
  function selectedFlightPathGeoJSON() {
    if (!state.selectedIcao) {
      return { type: 'FeatureCollection', features: [] };
    }
    const flight = state.flights.find((f) => f.icao24 === state.selectedIcao);
    if (!flight) {
      return { type: 'FeatureCollection', features: [] };
    }

    const features = [];

    // 1. Check if this flight matches a user-added route with explicit origin & destination
    const addedMatch = INDIA.getAddedFlights().find(
      (a) =>
        (a.icao24 && a.icao24 === flight.icao24) ||
        (a.callsign && a.callsign === flight.callsign)
    );

    if (addedMatch) {
      const orig = INDIA.findAirport(addedMatch.originCode);
      const dest = INDIA.findAirport(addedMatch.destinationCode);
      if (orig && dest) {
        features.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: buildArcCoordinates(orig, dest) },
          properties: { kind: 'full-route' },
        });
        features.push(
          { type: 'Feature', geometry: { type: 'Point', coordinates: [orig.lon, orig.lat] }, properties: { label: orig.code } },
          { type: 'Feature', geometry: { type: 'Point', coordinates: [dest.lon, dest.lat] }, properties: { label: dest.code } }
        );
        return { type: 'FeatureCollection', features };
      }
    }

    // 2. Otherwise build flown trail (back-projected along reciprocal heading) + forward path to aligned destination
    const track = Number(flight.track || 0);
    const reciprocal = (track + 180) % 360;
    const originPoint = projectDestination(flight.lat, flight.lon, reciprocal, 260);
    const destAirport = inferDestinationAirport(flight);
    const destPoint = destAirport
      ? { lat: destAirport.lat, lon: destAirport.lon }
      : projectDestination(flight.lat, flight.lon, track, 320);

    // Completed leg (solid)
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: buildArcCoordinates(originPoint, { lat: flight.lat, lon: flight.lon }, 18),
      },
      properties: { kind: 'flown' },
    });

    // Projected/remaining leg (dashed)
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: buildArcCoordinates({ lat: flight.lat, lon: flight.lon }, destPoint, 20),
      },
      properties: { kind: 'projected' },
    });

    if (destAirport) {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [destAirport.lon, destAirport.lat] },
        properties: { label: destAirport.code },
      });
    }

    return { type: 'FeatureCollection', features };
  }

  function airportsGeoJSON() {
    return {
      type: 'FeatureCollection',
      features: INDIA.INDIA_AIRPORTS.map((airport) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [airport.lon, airport.lat] },
        properties: {
          code: airport.code,
          city: airport.city,
          name: airport.name,
          tier: airport.tier,
        },
      })),
    };
  }

  function addedRoutesGeoJSON() {
    // Hide background added routes while a single flight is isolated so ONLY that flight's path shows
    if (state.selectedIcao) {
      return { type: 'FeatureCollection', features: [] };
    }
    const flights = INDIA.getAddedFlights();
    const features = [];
    for (const flight of flights) {
      const origin = INDIA.findAirport(flight.originCode);
      const dest = INDIA.findAirport(flight.destinationCode);
      if (!origin || !dest) continue;
      features.push({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: buildArcCoordinates(origin, dest),
        },
        properties: {
          id: flight.id,
          label: `${flight.flightNumber} (${flight.originCode} → ${flight.destinationCode})`,
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }

  function filteredFlights() {
    const query = ($('#flight-search').value || '').trim().toLowerCase();
    const airline = $('#airline-filter').value;
    const altBand = $('#altitude-filter').value;
    const airportFocus = $('#airport-filter').value;
    const focusAirport = airportFocus !== 'ALL' ? INDIA.findAirport(airportFocus) : null;

    return state.flights.filter((f) => {
      if (airline !== 'ALL' && f.airlineName !== airline) return false;
      if (altBand === 'enroute' && f.onGround) return false;
      if (altBand === 'ground' && !f.onGround) return false;
      if (altBand === 'below10k' && (f.onGround || f.altitudeFt == null || f.altitudeFt >= 10000)) return false;
      if (altBand === 'mid10k30k' && (f.onGround || f.altitudeFt == null || f.altitudeFt < 10000 || f.altitudeFt > 30000)) return false;
      if (altBand === 'above30k' && (f.onGround || f.altitudeFt == null || f.altitudeFt <= 30000)) return false;

      if (focusAirport) {
        const dist = INDIA.haversineKm(f.lat, f.lon, focusAirport.lat, focusAirport.lon);
        if (dist > 280) return false;
      }

      if (query) {
        const hay = [
          f.callsign,
          f.icao24,
          f.airlineName,
          f.airlineCode,
          f.registration,
          f.aircraftType,
          f.nearestAirport ? `${f.nearestAirport.code} ${f.nearestAirport.city}` : '',
        ].join(' ').toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  function aircraftGeoJSON(flights) {
    return {
      type: 'FeatureCollection',
      features: flights
        .filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon))
        .map((f) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
          properties: {
            icao24: f.icao24,
            callsign: f.callsign,
            airlineName: f.airlineName,
            altitudeFt: f.altitudeFt != null ? f.altitudeFt : -1,
            track: Number(f.track) || 0,
            onGround: f.onGround ? 1 : 0,
            selected: f.icao24 === state.selectedIcao ? 1 : 0,
          },
        })),
    };
  }

  function syncMapSources() {
    if (!map || !state.mapReady) return;
    const filtered = filteredFlights();

    const acSource = map.getSource('live-aircraft');
    if (acSource) acSource.setData(aircraftGeoJSON(filtered));

    const routeSource = map.getSource('added-routes');
    if (routeSource) routeSource.setData(addedRoutesGeoJSON());

    const selectedPathSource = map.getSource('selected-flight-path');
    if (selectedPathSource) selectedPathSource.setData(selectedFlightPathGeoJSON());

    const showAirports = $('#toggle-airports').checked;
    const showRoutes = $('#toggle-added-routes').checked && !state.selectedIcao;

    for (const layerId of ['india-airports-circles', 'india-airports-labels']) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', showAirports ? 'visible' : 'none');
      }
    }
    if (map.getLayer('added-routes-line')) {
      map.setLayoutProperty('added-routes-line', 'visibility', showRoutes ? 'visible' : 'none');
    }

    $('#map-visible-count').textContent = `${filtered.length} aircraft shown`;
  }

  function setupMapLayers() {
    if (!map) return;

    try {
      if (!map.hasImage('plane-icon')) {
        map.addImage('plane-icon', createPlaneImageData(), { sdf: true });
      }
    } catch (err) {
      console.error('Failed to register plane-icon:', err);
    }

    if (!map.getSource('added-routes')) {
      map.addSource('added-routes', { type: 'geojson', data: addedRoutesGeoJSON() });
      map.addLayer({
        id: 'added-routes-line',
        type: 'line',
        source: 'added-routes',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 2.2,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      });
    }

    // Isolated path for the single selected flight
    if (!map.getSource('selected-flight-path')) {
      map.addSource('selected-flight-path', { type: 'geojson', data: selectedFlightPathGeoJSON() });
      map.addLayer({
        id: 'selected-flight-path-solid',
        type: 'line',
        source: 'selected-flight-path',
        filter: ['!=', ['get', 'kind'], 'projected'],
        paint: {
          'line-color': '#0ea5e9',
          'line-width': 3.2,
          'line-opacity': 0.95,
        },
      });
      map.addLayer({
        id: 'selected-flight-path-projected',
        type: 'line',
        source: 'selected-flight-path',
        filter: ['==', ['get', 'kind'], 'projected'],
        paint: {
          'line-color': '#38bdf8',
          'line-width': 2.6,
          'line-dasharray': [2.5, 2.5],
          'line-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'selected-flight-endpoints',
        type: 'circle',
        source: 'selected-flight-path',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 6,
          'circle-color': '#0ea5e9',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
    }

    if (!map.getSource('india-airports')) {
      map.addSource('india-airports', { type: 'geojson', data: airportsGeoJSON() });
      map.addLayer({
        id: 'india-airports-circles',
        type: 'circle',
        source: 'india-airports',
        paint: {
          'circle-radius': ['match', ['get', 'tier'], 'Tier 1', 5, 'Tier 2', 3.8, 3],
          'circle-color': '#167f73',
          'circle-stroke-width': 1.4,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'india-airports-labels',
        type: 'symbol',
        source: 'india-airports',
        minzoom: 4.1,
        layout: {
          'text-field': ['get', 'code'],
          'text-size': 10,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': $('#toggle-dark-map').checked && !state.usingRasterFallback ? '#cbe5dd' : '#1b3d37',
          'text-halo-color': $('#toggle-dark-map').checked && !state.usingRasterFallback ? '#0c161b' : '#ffffff',
          'text-halo-width': 1.5,
        },
      });
    }

    if (!map.getSource('live-aircraft')) {
      map.addSource('live-aircraft', { type: 'geojson', data: aircraftGeoJSON(filteredFlights()) });

      // Fallback circle layer underneath in case WebGL SDF texture is blocked
      map.addLayer({
        id: 'live-aircraft-halo',
        type: 'circle',
        source: 'live-aircraft',
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'selected'], 1], 11,
            4,
          ],
          'circle-color': [
            'case',
            ['==', ['get', 'selected'], 1], 'rgba(56, 189, 248, 0.28)',
            'rgba(15, 23, 42, 0.15)',
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'selected'], 1], 2,
            0,
          ],
          'circle-stroke-color': '#38bdf8',
        },
      });

      map.addLayer({
        id: 'live-aircraft-icons',
        type: 'symbol',
        source: 'live-aircraft',
        layout: {
          'icon-image': 'plane-icon',
          'icon-size': [
            'case',
            ['==', ['get', 'selected'], 1], 0.9,
            ['interpolate', ['linear'], ['zoom'], 4, 0.52, 8, 0.78],
          ],
          'icon-rotate': ['get', 'track'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: {
          'icon-color': [
            'case',
            ['==', ['get', 'selected'], 1], '#0ea5e9',
            ['==', ['get', 'onGround'], 1], '#64748b',
            ['<', ['get', 'altitudeFt'], 0], '#64748b',
            ['<', ['get', 'altitudeFt'], 10000], '#10b981',
            ['<=', ['get', 'altitudeFt'], 30000], '#f59e0b',
            '#ef4444',
          ],
          'icon-halo-color': '#0f172a',
          'icon-halo-width': 0.8,
          'icon-opacity': [
            'case',
            ['==', ['get', 'selected'], 1], 1,
            state.selectedIcao ? 0.55 : 0.96,
          ],
        },
      });
    }

    state.mapReady = true;
    syncMapSources();
  }

  function initMap() {
    if (typeof window.maplibregl === 'undefined') {
      showNotice('MapLibre GL failed to load from CDN. Check internet access to render the interactive map.');
      return;
    }
    const styleUrl = $('#toggle-dark-map').checked ? MAP_STYLES.dark : MAP_STYLES.light;
    map = new window.maplibregl.Map({
      container: 'india-map',
      style: styleUrl,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 3.6,
      maxZoom: 12,
      maxBounds: INDIA_MAX_BOUNDS,
      attributionControl: true,
    });
    map.addControl(new window.maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');

    map.on('style.load', setupMapLayers);
    map.on('error', () => {
      if (!state.usingRasterFallback && !state.mapReady) {
        state.usingRasterFallback = true;
        map.setStyle(MAP_STYLES.rasterFallback);
      }
    });

    map.on('click', 'live-aircraft-icons', (event) => {
      const feature = event.features && event.features[0];
      if (!feature) return;
      selectAircraft(feature.properties.icao24, false);
    });

    // Clicking empty map clears the isolated flight path
    map.on('click', (event) => {
      const hit = map.queryRenderedFeatures(event.point, {
        layers: ['live-aircraft-icons', 'india-airports-circles'].filter((id) => map.getLayer(id)),
      });
      if (!hit.length && state.selectedIcao) {
        state.selectedIcao = null;
        renderAllViews();
      }
    });

    map.on('mouseenter', 'live-aircraft-icons', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'live-aircraft-icons', () => {
      map.getCanvas().style.cursor = '';
    });
    map.on('click', 'india-airports-circles', (event) => {
      const feature = event.features && event.features[0];
      if (!feature) return;
      const code = feature.properties.code;
      $('#airport-filter').value = code;
      focusAirportOnMap(code);
      renderAllViews();
    });
  }

  function focusAirportOnMap(code) {
    if (!map) return;
    if (code === 'ALL') {
      map.flyTo({ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, essential: true });
      return;
    }
    const airport = INDIA.findAirport(code);
    if (airport) {
      map.flyTo({ center: [airport.lon, airport.lat], zoom: 6.4, essential: true });
    }
  }

  function showNotice(message) {
    const box = $('#live-notice');
    if (!box) return;
    if (!message) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = message;
    box.classList.remove('hidden');
  }

  function populateDropdowns() {
    const airportSelects = ['#af-origin', '#af-destination'];
    for (const selector of airportSelects) {
      const el = $(selector);
      el.innerHTML = INDIA.INDIA_AIRPORTS.map((a) => (
        `<option value="${escapeHTML(a.code)}">${escapeHTML(a.city)} (${escapeHTML(a.code)}) — ${escapeHTML(a.state)}</option>`
      )).join('');
    }
    $('#af-origin').value = 'BLR';
    $('#af-destination').value = 'GOI';

    $('#airport-filter').innerHTML = '<option value="ALL">All India (full airspace)</option>' +
      INDIA.INDIA_AIRPORTS.map((a) => (
        `<option value="${escapeHTML(a.code)}">${escapeHTML(a.city)} (${escapeHTML(a.code)})</option>`
      )).join('');

    $('#af-airline').innerHTML = INDIA.INDIA_AIRLINES.map((a) => (
      `<option value="${escapeHTML(a.name)}">${escapeHTML(a.name)} (${escapeHTML(a.iata)})</option>`
    )).join('') + '<option value="Other Indian Carrier">Other / Charter</option>';
  }

  function updateAirlineDropdown(flights) {
    const current = $('#airline-filter').value;
    const names = new Set(INDIA.INDIA_AIRLINES.map((a) => a.name));
    for (const f of flights) {
      if (f.airlineName) names.add(f.airlineName);
    }
    const sorted = [...names].sort((a, b) => a.localeCompare(b));
    $('#airline-filter').innerHTML = '<option value="ALL">All airlines in India</option>' +
      sorted.map((name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
    if ([...names, 'ALL'].includes(current)) {
      $('#airline-filter').value = current;
    }
  }

  function updateMetrics(payload) {
    const m = payload.metrics || {};
    const total = m.totalTracked ?? state.flights.length;
    const enRoute = m.enRoute ?? 0;
    const onGround = m.onGround ?? 0;
    const avgAlt = m.avgAltitudeFt ?? 0;
    $('#m-total').textContent = total.toLocaleString('en-IN');
    $('#m-enroute').textContent = enRoute.toLocaleString('en-IN');
    $('#m-avg-alt').textContent = avgAlt ? `${avgAlt.toLocaleString('en-IN')} ft` : '—';
    $('#m-ground').textContent = onGround.toLocaleString('en-IN');
    $('#metrics-source').textContent = payload.source || 'India ADS-B';

    const bands = m.altitudeBands || { below10k: 0, mid10kTo30k: 0, above30k: 0 };
    const bandTotal = Math.max(1, bands.below10k + bands.mid10kTo30k + bands.above30k);
    $('#val-low').textContent = bands.below10k;
    $('#val-mid').textContent = bands.mid10kTo30k;
    $('#val-high').textContent = bands.above30k;
    $('#bar-low').style.width = `${Math.round((bands.below10k / bandTotal) * 100)}%`;
    $('#bar-mid').style.width = `${Math.round((bands.mid10kTo30k / bandTotal) * 100)}%`;
    $('#bar-high').style.width = `${Math.round((bands.above30k / bandTotal) * 100)}%`;

    const activeAirline = $('#airline-filter').value;
    const topAirlines = m.topAirlines || [];
    $('#top-airlines-chips').innerHTML = topAirlines.map((item) => (
      `<button type="button" class="airline-chip ${activeAirline === item.name ? 'active' : ''}" data-airline="${escapeHTML(item.name)}">${escapeHTML(item.name)} (${item.count})</button>`
    )).join('');
  }

  function renderLiveList() {
    const list = filteredFlights();
    $('#tab-live-count').textContent = list.length;
    const container = $('#live-flight-items');
    if (!list.length) {
      container.innerHTML = '<div class="list-empty">No live aircraft match these India filters right now.</div>';
      return;
    }
    const sorted = [...list].sort((a, b) => (b.altitudeFt || 0) - (a.altitudeFt || 0)).slice(0, 80);
    container.innerHTML = sorted.map((f) => {
      const altText = f.onGround ? 'On ground' : (f.altitudeFt != null ? `${f.altitudeFt.toLocaleString('en-IN')} ft` : '—');
      const spdText = f.groundSpeedKts != null ? `${f.groundSpeedKts} kts` : '—';
      const nearText = f.nearestAirport ? `Near ${f.nearestAirport.code} (${f.nearestAirport.distanceKm} km)` : 'India airspace';
      const isSelected = f.icao24 === state.selectedIcao;
      return `<article class="flight-item ${isSelected ? 'selected' : ''}" data-icao="${escapeHTML(f.icao24)}">
        <div class="flight-item-top">
          <strong>${escapeHTML(f.callsign)}</strong>
          <span>${escapeHTML(altText)}</span>
        </div>
        <div class="flight-item-meta">
          <span>${escapeHTML(f.airlineName)}${f.aircraftType ? ` · ${escapeHTML(f.aircraftType)}` : ''}</span>
          <span>${escapeHTML(spdText)}</span>
        </div>
        <div class="flight-item-actions">
          <small style="color:#85938e;font-size:9.5px">${escapeHTML(nearText)}</small>
          <button type="button" class="mini-action-btn" data-add-live="${escapeHTML(f.icao24)}">+ Add flight</button>
        </div>
      </article>`;
    }).join('');
  }

  function renderAddedList() {
    const added = INDIA.getAddedFlights();
    $('#tab-added-count').textContent = added.length;
    const container = $('#added-flight-items');
    if (!added.length) {
      container.innerHTML = '<div class="list-empty">No flights added yet. Click any live aircraft or use <strong>+ Add Indian flight</strong> to add any Indian route.</div>';
      return;
    }
    container.innerHTML = added.map((f) => {
      const fareLabel = f.farePerPerson > 0 ? `₹${f.farePerPerson.toLocaleString('en-IN')}` : 'Auto est.';
      const tag = f.sourceType === 'live-adsb' ? 'Live ADS-B' : 'Added flight';
      return `<article class="flight-item" data-added-id="${escapeHTML(f.id)}">
        <div class="flight-item-top">
          <strong>${escapeHTML(f.flightNumber)} · ${escapeHTML(f.originCode)} → ${escapeHTML(f.destinationCode)}</strong>
          <span>${escapeHTML(fareLabel)}</span>
        </div>
        <div class="flight-item-meta">
          <span>${escapeHTML(f.airline)} · ${escapeHTML(f.departTime)}–${escapeHTML(f.arriveTime)}</span>
          <span>${escapeHTML(tag)}</span>
        </div>
        <div class="flight-item-actions">
          <a class="mini-action-btn" href="index.html?from=${encodeURIComponent(f.originCity)}&to=${encodeURIComponent(f.destinationCity)}">Use in Dashboard →</a>
          <button type="button" class="mini-remove-btn" data-remove-flight="${escapeHTML(f.id)}">Remove</button>
        </div>
      </article>`;
    }).join('');
  }

  function renderInspector() {
    const inspector = $('#aircraft-inspector');
    const flight = state.flights.find((f) => f.icao24 === state.selectedIcao);
    if (!flight) {
      inspector.classList.add('hidden');
      return;
    }
    $('#insp-airline-badge').textContent = flight.onGround ? 'ON GROUND · INDIA' : 'LIVE IN INDIA AIRSPACE';
    $('#insp-callsign').textContent = flight.callsign;
    $('#insp-subtitle').textContent = [
      flight.airlineName,
      flight.aircraftType || null,
      flight.registration || null,
    ].filter(Boolean).join(' · ');
    $('#insp-alt').textContent = flight.onGround
      ? 'On ground'
      : (flight.altitudeFt != null ? `${flight.altitudeFt.toLocaleString('en-IN')} ft (${flight.altitudeM} m)` : '—');
    $('#insp-speed').textContent = flight.groundSpeedKts != null
      ? `${flight.groundSpeedKts} kts (${flight.groundSpeedKmh} km/h)`
      : '—';
    $('#insp-track').textContent = `${Math.round(flight.track || 0)}°`;
    $('#insp-vrate').textContent = flight.verticalRateFpm != null
      ? `${flight.verticalRateFpm > 0 ? '+' : ''}${flight.verticalRateFpm} fpm`
      : '0 fpm';
    $('#insp-airport').textContent = flight.nearestAirport
      ? `${flight.nearestAirport.city} (${flight.nearestAirport.code}) · ${flight.nearestAirport.distanceKm} km`
      : 'India FIR';
    $('#insp-icao').textContent = `${flight.icao24.toUpperCase()}${flight.squawk ? ` · ${flight.squawk}` : ''}`;
    $('#insp-coords').textContent = `${flight.lat.toFixed(3)}°N, ${flight.lon.toFixed(3)}°E`;
    inspector.classList.remove('hidden');
  }

  function selectAircraft(icao24, flyTo = true) {
    state.selectedIcao = state.selectedIcao === icao24 ? null : icao24;
    const flight = state.flights.find((f) => f.icao24 === state.selectedIcao);
    if (flight && flyTo && map) {
      map.flyTo({ center: [flight.lon, flight.lat], zoom: Math.max(map.getZoom(), 6.2), essential: true });
    }
    renderAllViews();
  }

  function renderAllViews() {
    renderLiveList();
    renderAddedList();
    renderInspector();
    syncMapSources();
  }

  function openAddFlightModal(liveFlight = null) {
    const dialog = $('#add-flight-dialog');
    $('#af-source-type').value = liveFlight ? 'live-adsb' : 'custom';
    $('#af-icao24').value = liveFlight ? liveFlight.icao24 : '';
    $('#af-alt').value = liveFlight && liveFlight.altitudeFt != null ? String(liveFlight.altitudeFt) : '';
    $('#af-speed').value = liveFlight && liveFlight.groundSpeedKts != null ? String(liveFlight.groundSpeedKts) : '';

    if (liveFlight) {
      const nearestCode = liveFlight.nearestAirport ? liveFlight.nearestAirport.code : 'DEL';
      const inferredDest = inferDestinationAirport(liveFlight);
      $('#af-origin').value = nearestCode;
      $('#af-destination').value = inferredDest && inferredDest.code !== nearestCode
        ? inferredDest.code
        : (nearestCode === 'BOM' ? 'DEL' : 'BOM');
      const airlineOption = [...$('#af-airline').options].find((o) => o.value === liveFlight.airlineName);
      $('#af-airline').value = airlineOption ? airlineOption.value : 'Other Indian Carrier';
      $('#af-number').value = liveFlight.callsign;
    } else {
      const focus = $('#airport-filter').value;
      if (focus !== 'ALL') $('#af-origin').value = focus;
      if ($('#af-origin').value === $('#af-destination').value) {
        $('#af-destination').value = $('#af-origin').value === 'DEL' ? 'BOM' : 'DEL';
      }
      $('#af-number').value = '';
      $('#af-fare').value = '';
    }
    dialog.showModal();
  }

  function updateFreshnessText() {
    if (!state.lastSnapshotAt) return;
    const sec = Math.max(0, Math.round(Date.now() / 1000 - state.lastSnapshotAt));
    $('#map-freshness').textContent = `Updated · ${sec < 5 ? 'just now' : `${sec}s ago`} · ${state.sourceLabel}`;
  }

  async function fetchDirectOpenSkyFallback() {
    const { minLat, minLon, maxLat, maxLon } = INDIA.INDIA_BOUNDS;
    const url = `https://opensky-network.org/api/states/all?lamin=${minLat}&lomin=${minLon}&lamax=${maxLat}&lomax=${maxLon}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OpenSky returned ${res.status}`);
    const data = await res.json();
    const states = Array.isArray(data.states) ? data.states : [];
    const flights = [];
    for (const row of states) {
      if (!Array.isArray(row) || row[5] == null || row[6] == null) continue;
      const lat = Number(row[6]);
      const lon = Number(row[5]);
      if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) continue;
      const callsign = String(row[1] || row[0] || '').trim().toUpperCase();
      const prefix = callsign.slice(0, 3);
      const airlineMatch = INDIA.INDIA_AIRLINES.find((a) => a.icao === prefix);
      const rawAlt = row[13] != null ? row[13] : row[7];
      const altFt = rawAlt != null ? Math.round(Number(rawAlt) * 3.28084) : null;
      const spdKts = row[9] != null ? Math.round(Number(row[9]) * 1.94384) : null;
      let nearest = null;
      let bestDist = Infinity;
      for (const a of INDIA.INDIA_AIRPORTS) {
        const d = INDIA.haversineKm(lat, lon, a.lat, a.lon);
        if (d < bestDist) { bestDist = d; nearest = { code: a.code, city: a.city, distanceKm: Math.round(d) }; }
      }
      flights.push({
        icao24: String(row[0] || '').toLowerCase(),
        callsign,
        airlineCode: airlineMatch ? airlineMatch.iata : '',
        airlineName: airlineMatch ? airlineMatch.name : 'Other / Private',
        lat,
        lon,
        altitudeFt: row[8] ? 0 : altFt,
        altitudeM: altFt != null ? Math.round(altFt * 0.3048) : null,
        groundSpeedKts: spdKts,
        groundSpeedKmh: spdKts != null ? Math.round(spdKts * 1.852) : null,
        track: row[10] != null ? Number(row[10]) : 0,
        verticalRateFpm: row[11] != null ? Math.round(Number(row[11]) * 196.85) : 0,
        onGround: Boolean(row[8]),
        squawk: String(row[14] || ''),
        aircraftType: '',
        registration: '',
        nearestAirport: nearest,
      });
    }
    const enRoute = flights.filter((f) => !f.onGround);
    const alts = enRoute.map((f) => f.altitudeFt).filter((a) => typeof a === 'number' && a > 0);
    return {
      ok: true,
      source: 'OpenSky Network (direct browser)',
      snapshotAt: data.time || Math.floor(Date.now() / 1000),
      flights,
      metrics: {
        totalTracked: flights.length,
        enRoute: enRoute.length,
        onGround: flights.length - enRoute.length,
        avgAltitudeFt: alts.length ? Math.round(alts.reduce((s, v) => s + v, 0) / alts.length) : 0,
        altitudeBands: {
          below10k: alts.filter((a) => a < 10000).length,
          mid10kTo30k: alts.filter((a) => a >= 10000 && a <= 30000).length,
          above30k: alts.filter((a) => a > 30000).length,
        },
        topAirlines: [],
      },
    };
  }

  async function refreshLiveFlights(force = false) {
    const statusText = $('#live-status-text');
    const statusDot = $('#live-status-dot');
    statusText.textContent = 'Refreshing India radar…';

    try {
      let payload;
      try {
        const res = await fetch(`${API_BASE}/api/live-flights${force ? '?refresh=1' : ''}`, {
          headers: { Accept: 'application/json' },
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || `Server returned ${res.status}`);
        payload = json;
      } catch (serverErr) {
        payload = await fetchDirectOpenSkyFallback();
        if (!payload.flights.length) throw serverErr;
      }

      state.flights = payload.flights || [];
      state.lastSnapshotAt = payload.snapshotAt || Math.floor(Date.now() / 1000);
      state.sourceLabel = payload.source || 'India ADS-B';

      statusDot.classList.remove('unconfigured', 'error');
      statusText.textContent = `Live · ${state.flights.length} flights in India`;
      showNotice(payload.warning || '');

      updateAirlineDropdown(state.flights);
      updateMetrics(payload);
      updateFreshnessText();
      renderAllViews();
    } catch (error) {
      statusDot.classList.add('error');
      statusText.textContent = 'Live feed unavailable';
      showNotice(`Unable to reach live India ADS-B feeds right now (${error.message}). Start python server.py with internet access or retry shortly. You can still browse all 40 Indian airports and add custom flights.`);
    }
  }

  function resetPollTimer() {
    clearInterval(state.pollTimer);
    const ms = Number($('#poll-interval').value);
    if (ms > 0) {
      state.pollTimer = setInterval(() => refreshLiveFlights(false), ms);
    }
  }

  function bindEvents() {
    for (const selector of ['#flight-search', '#airline-filter', '#altitude-filter']) {
      $(selector).addEventListener('input', renderAllViews);
      $(selector).addEventListener('change', renderAllViews);
    }

    $('#airport-filter').addEventListener('change', () => {
      focusAirportOnMap($('#airport-filter').value);
      renderAllViews();
    });

    $('#toggle-airports').addEventListener('change', syncMapSources);
    $('#toggle-added-routes').addEventListener('change', syncMapSources);
    $('#toggle-dark-map').addEventListener('change', () => {
      if (!map) return;
      state.mapReady = false;
      state.usingRasterFallback = false;
      map.setStyle($('#toggle-dark-map').checked ? MAP_STYLES.dark : MAP_STYLES.light);
    });

    $('#poll-interval').addEventListener('change', resetPollTimer);
    $('#refresh-now').addEventListener('click', () => refreshLiveFlights(true));
    $('#close-inspector').addEventListener('click', () => {
      state.selectedIcao = null;
      renderAllViews();
    });

    $('#insp-add-btn').addEventListener('click', () => {
      const flight = state.flights.find((f) => f.icao24 === state.selectedIcao);
      openAddFlightModal(flight || null);
    });

    $('#open-add-flight').addEventListener('click', () => openAddFlightModal(null));
    $('#sidebar-add-btn').addEventListener('click', () => openAddFlightModal(null));

    $('#clear-added-btn').addEventListener('click', () => {
      INDIA.clearFlights();
      renderAllViews();
      showToast('Cleared added Indian flights.');
    });

    $('#top-airlines-chips').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-airline]');
      if (!chip) return;
      const name = chip.dataset.airline;
      const select = $('#airline-filter');
      select.value = select.value === name ? 'ALL' : name;
      renderAllViews();
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
        });
        const isLive = btn.dataset.tab === 'live';
        $('#panel-live').classList.toggle('hidden', !isLive);
        $('#panel-added').classList.toggle('hidden', isLive);
      });
    });

    $('#live-flight-items').addEventListener('click', (event) => {
      const addBtn = event.target.closest('[data-add-live]');
      if (addBtn) {
        event.stopPropagation();
        const flight = state.flights.find((f) => f.icao24 === addBtn.dataset.addLive);
        openAddFlightModal(flight || null);
        return;
      }
      const card = event.target.closest('[data-icao]');
      if (card) selectAircraft(card.dataset.icao, true);
    });

    $('#added-flight-items').addEventListener('click', (event) => {
      const removeBtn = event.target.closest('[data-remove-flight]');
      if (removeBtn) {
        event.stopPropagation();
        INDIA.removeFlight(removeBtn.dataset.removeFlight);
        renderAllViews();
        showToast('Removed flight from TripSplit.');
        return;
      }
      const card = event.target.closest('[data-added-id]');
      if (!card) return;
      const added = INDIA.getAddedFlights().find((f) => f.id === card.dataset.addedId);
      const origin = added ? INDIA.findAirport(added.originCode) : null;
      const dest = added ? INDIA.findAirport(added.destinationCode) : null;
      if (origin && dest && map) {
        map.fitBounds(
          [
            [Math.min(origin.lon, dest.lon), Math.min(origin.lat, dest.lat)],
            [Math.max(origin.lon, dest.lon), Math.max(origin.lat, dest.lat)],
          ],
          { padding: 70, maxZoom: 7 }
        );
      }
    });

    $('#add-flight-form').addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        const saved = INDIA.addFlight({
          originCode: $('#af-origin').value,
          destinationCode: $('#af-destination').value,
          airline: $('#af-airline').value,
          flightNumber: $('#af-number').value,
          departTime: $('#af-depart').value,
          arriveTime: $('#af-arrive').value,
          stops: $('#af-stops').value,
          farePerPerson: $('#af-fare').value,
          bag: $('#af-bag').checked,
          sourceType: $('#af-source-type').value,
          icao24: $('#af-icao24').value,
          altitudeFt: $('#af-alt').value || null,
          groundSpeedKts: $('#af-speed').value || null,
        });
        $('#add-flight-dialog').close();
        renderAllViews();
        document.querySelector('[data-tab="added"]').click();
        showToast(`Added ${saved.flightNumber} (${saved.originCode} → ${saved.destinationCode}) to TripSplit.`);
      } catch (err) {
        showToast(err.message || 'Check your flight details.');
      }
    });

    document.addEventListener('click', (event) => {
      if (event.target.closest('[data-close]')) event.target.closest('dialog')?.close();
    });
    document.querySelectorAll('dialog').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  populateDropdowns();
  bindEvents();
  initMap();
  renderAddedList();
  refreshLiveFlights(false);
  resetPollTimer();
  state.freshnessTimer = setInterval(updateFreshnessText, 1000);
})();
