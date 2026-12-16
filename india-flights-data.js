(function (global) {
  'use strict';

  const STORAGE_KEY = 'tripsplit_added_india_flights_v1';

  const INDIA_BOUNDS = {
    minLat: 6.0,
    maxLat: 37.5,
    minLon: 68.0,
    maxLon: 97.5,
  };

  // Comprehensive India airport directory (Tier 1, Tier 2, and regional Tier 3 hubs)
  const INDIA_AIRPORTS = [
    { city: 'Delhi', name: 'Indira Gandhi International', code: 'DEL', icao: 'VIDP', state: 'Delhi NCR', tier: 'Tier 1', lat: 28.5562, lon: 77.1000, area: 'Aerocity', stay: [2600, 4300, 7200], hotels: ['Aerocity Express Stay', 'Connaught Boutique', 'The Imperial Grove'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'Mumbai', name: 'Chhatrapati Shivaji Maharaj Intl', code: 'BOM', icao: 'VABB', state: 'Maharashtra', tier: 'Tier 1', lat: 19.0896, lon: 72.8656, area: 'Bandra Kurla', stay: [2900, 4800, 7900], hotels: ['Bandra Harbor Rooms', 'Colaba Heritage Inn', 'The Marine House'], rating: ['4.2', '4.5', '4.8'] },
    { city: 'Bengaluru', name: 'Kempegowda International', code: 'BLR', icao: 'VOBL', state: 'Karnataka', tier: 'Tier 1', lat: 13.1986, lon: 77.7066, area: 'Indiranagar', stay: [2400, 4000, 6600], hotels: ['Cubbon Corner Rooms', 'Indiranagar Loft', 'The Banyan Courtyard'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'Hyderabad', name: 'Rajiv Gandhi International', code: 'HYD', icao: 'VOHS', state: 'Telangana', tier: 'Tier 1', lat: 17.2403, lon: 78.4294, area: 'Jubilee Hills', stay: [2200, 3600, 6100], hotels: ['Banjara View Stay', 'Jubilee Courtyard', 'Deccan Pearl Hotel'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Chennai', name: 'Chennai International', code: 'MAA', icao: 'VOMM', state: 'Tamil Nadu', tier: 'Tier 1', lat: 12.9941, lon: 80.1709, area: 'Mylapore', stay: [2200, 3600, 5900], hotels: ['Marina Breeze Rooms', 'Mylapore House', 'Coromandel Retreat'], rating: ['4.0', '4.5', '4.7'] },
    { city: 'Kolkata', name: 'Netaji Subhas Chandra Bose Intl', code: 'CCU', icao: 'VECC', state: 'West Bengal', tier: 'Tier 1', lat: 22.6547, lon: 88.4467, area: 'Park Street', stay: [2100, 3500, 5800], hotels: ['Park Lane Guesthouse', 'Hooghly Heritage Stay', 'The Bengal Residency'], rating: ['4.1', '4.4', '4.7'] },
    { city: 'Pune', name: 'Pune International', code: 'PNQ', icao: 'VAPO', state: 'Maharashtra', tier: 'Tier 1', lat: 18.5822, lon: 73.9197, area: 'Koregaon Park', stay: [2300, 3600, 5600], hotels: ['Garden Lane Stay', 'The Poona House', 'Riverside Studio Hotel'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Ahmedabad', name: 'Sardar Vallabhbhai Patel Intl', code: 'AMD', icao: 'VAAH', state: 'Gujarat', tier: 'Tier 1', lat: 23.0734, lon: 72.6266, area: 'Navrangpura', stay: [2100, 3400, 5600], hotels: ['Sabarmati Inn', 'Pol Heritage House', 'Riverfront Atelier'], rating: ['4.0', '4.4', '4.7'] },
    { city: 'Goa', name: 'Goa Dabolim Airport', code: 'GOI', icao: 'VOGO', state: 'Goa', tier: 'Tier 2', lat: 15.3808, lon: 73.8314, area: 'Candolim', stay: [2400, 3850, 6250], hotels: ['Coastal Grove Stay', 'Casa Nila Boutique', 'The Quiet Palm'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'North Goa (Mopa)', name: 'Manohar International Airport', code: 'GOX', icao: 'VOGA', state: 'Goa', tier: 'Tier 2', lat: 15.7364, lon: 73.8682, area: 'Morjim & Assagao', stay: [2500, 4100, 6700], hotels: ['Assagao Palm Villa', 'Mandrem Sand Stay', 'Chapora Ridge House'], rating: ['4.2', '4.6', '4.8'] },
    { city: 'Jaipur', name: 'Jaipur International', code: 'JAI', icao: 'VIJP', state: 'Rajasthan', tier: 'Tier 2', lat: 26.8242, lon: 75.8122, area: 'C-Scheme', stay: [2100, 3500, 5700], hotels: ['Pink City Guesthouse', 'Hawa Mahal House', 'The Amber Courtyard'], rating: ['4.0', '4.5', '4.8'] },
    { city: 'Kochi', name: 'Cochin International', code: 'COK', icao: 'VOCI', state: 'Kerala', tier: 'Tier 2', lat: 10.1520, lon: 76.4019, area: 'Fort Kochi', stay: [2200, 3700, 5900], hotels: ['Harbor Light Rooms', 'Pepper Tree House', 'The Malabar Retreat'], rating: ['4.2', '4.6', '4.8'] },
    { city: 'Lucknow', name: 'Chaudhary Charan Singh Intl', code: 'LKO', icao: 'VILK', state: 'Uttar Pradesh', tier: 'Tier 2', lat: 26.7606, lon: 80.8893, area: 'Hazratganj', stay: [1900, 3200, 5200], hotels: ['Gomti View Stay', 'Hazratganj Manor', 'Nawabi Courtyard'], rating: ['4.0', '4.4', '4.7'] },
    { city: 'Guwahati', name: 'Lokpriya Gopinath Bordoloi Intl', code: 'GAU', icao: 'VEGT', state: 'Assam', tier: 'Tier 2', lat: 26.1061, lon: 91.5859, area: 'Brahmaputra Riverfront', stay: [2000, 3300, 5300], hotels: ['Umananda Guest House', 'Nilachal Boutique', 'Brahmaputra Terrace'], rating: ['4.1', '4.4', '4.7'] },
    { city: 'Thiruvananthapuram', name: 'Trivandrum International', code: 'TRV', icao: 'VOTV', state: 'Kerala', tier: 'Tier 2', lat: 8.4821, lon: 76.9200, area: 'Kovalam', stay: [2100, 3500, 5800], hotels: ['Palm Cove Stay', 'Kovalam Cliff House', 'Arabian Sea Villa'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Chandigarh', name: 'Shaheed Bhagat Singh Intl', code: 'IXC', icao: 'VICG', state: 'Chandigarh', tier: 'Tier 2', lat: 30.6735, lon: 76.7885, area: 'Sector 17', stay: [2100, 3400, 5600], hotels: ['Capitol Pine Stay', 'Sector 17 Boutique', 'Shivalik Retreat'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Srinagar', name: 'Sheikh ul-Alam International', code: 'SXR', icao: 'VISR', state: 'Jammu & Kashmir', tier: 'Tier 2', lat: 33.9871, lon: 74.7742, area: 'Dal Lake', stay: [2300, 3900, 6400], hotels: ['Chinar Garden Stay', 'Dal Heritage Houseboat', 'Zabarwan Lodge'], rating: ['4.2', '4.6', '4.8'] },
    { city: 'Amritsar', name: 'Sri Guru Ram Dass Jee Intl', code: 'ATQ', icao: 'VIAR', state: 'Punjab', tier: 'Tier 2', lat: 31.7096, lon: 74.7973, area: 'Ranjit Avenue', stay: [1900, 3200, 5100], hotels: ['Golden Heritage Stay', 'Ranjit Courtyard', 'Amritsar Haveli'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Bhubaneswar', name: 'Biju Patnaik International', code: 'BBI', icao: 'VEBS', state: 'Odisha', tier: 'Tier 2', lat: 20.2444, lon: 85.8178, area: 'Saheed Nagar', stay: [1900, 3100, 5000], hotels: ['Kalinga Studio', 'Temple View Inn', 'Odisha Palm Residency'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Patna', name: 'Jay Prakash Narayan Intl', code: 'PAT', icao: 'VEPT', state: 'Bihar', tier: 'Tier 2', lat: 25.5913, lon: 85.0880, area: 'Boring Road', stay: [1800, 3000, 4800], hotels: ['Ganga Vista Stay', 'Patliputra House', 'Maurya Residency'], rating: ['4.0', '4.3', '4.6'] },
    { city: 'Varanasi', name: 'Lal Bahadur Shastri Intl', code: 'VNS', icao: 'VIBN', state: 'Uttar Pradesh', tier: 'Tier 2', lat: 25.4524, lon: 82.8593, area: 'Assi Ghat', stay: [2000, 3400, 5700], hotels: ['Ghatside Rooms', 'Kashi Courtyard', 'Banaras River House'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'Indore', name: 'Devi Ahilya Bai Holkar', code: 'IDR', icao: 'VAID', state: 'Madhya Pradesh', tier: 'Tier 2', lat: 22.7217, lon: 75.8011, area: 'Vijay Nagar', stay: [1900, 3100, 5000], hotels: ['Malwa Stay', 'Holkar Boutique', 'Rajwada Residency'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Nagpur', name: 'Dr. Babasaheb Ambedkar Intl', code: 'NAG', icao: 'VANP', state: 'Maharashtra', tier: 'Tier 2', lat: 21.0922, lon: 79.0472, area: 'Civil Lines', stay: [1900, 3100, 4900], hotels: ['Orange City Inn', 'Zero Mile Stay', 'Vidarbha Manor'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Visakhapatnam', name: 'Visakhapatnam Airport', code: 'VTZ', icao: 'VOVZ', state: 'Andhra Pradesh', tier: 'Tier 2', lat: 17.7212, lon: 83.2245, area: 'RK Beach', stay: [2000, 3300, 5400], hotels: ['Bay Breeze Rooms', 'Waltair Sea House', 'Kailasa Horizon'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Surat', name: 'Surat International', code: 'STV', icao: 'VASU', state: 'Gujarat', tier: 'Tier 2', lat: 21.1141, lon: 72.7418, area: 'Dumas Road', stay: [1900, 3100, 5000], hotels: ['Tapi Riverside Inn', 'Dumas Suites', 'Diamond City Stay'], rating: ['4.0', '4.3', '4.6'] },
    { city: 'Coimbatore', name: 'Coimbatore International', code: 'CJB', icao: 'VOCB', state: 'Tamil Nadu', tier: 'Tier 2', lat: 11.0300, lon: 77.0434, area: 'Race Course', stay: [1900, 3200, 5100], hotels: ['Nilgiri Foothill Stay', 'Race Course House', 'Kovai Courtyard'], rating: ['4.0', '4.4', '4.7'] },
    { city: 'Mangaluru', name: 'Mangaluru International', code: 'IXE', icao: 'VOML', state: 'Karnataka', tier: 'Tier 2', lat: 12.9613, lon: 74.8901, area: 'Kadri', stay: [1900, 3100, 5000], hotels: ['Coastal Spice Stay', 'Panambur View Inn', 'Kadri Manor'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Kozhikode', name: 'Calicut International', code: 'CCJ', icao: 'VOCL', state: 'Kerala', tier: 'Tier 2', lat: 11.1368, lon: 75.9553, area: 'Kozhikode Beach', stay: [1900, 3200, 5100], hotels: ['Malabar Coast Inn', 'Kappad Heritage Stay', 'Zamorin House'], rating: ['4.0', '4.4', '4.7'] },
    { city: 'Madurai', name: 'Madurai Airport', code: 'IXM', icao: 'VOMD', state: 'Tamil Nadu', tier: 'Tier 3', lat: 9.8345, lon: 78.0934, area: 'KK Nagar', stay: [1800, 2900, 4700], hotels: ['Vaigai Corner Stay', 'Temple Town Inn', 'Pandya Courtyard'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Bagdogra', name: 'Bagdogra Airport', code: 'IXB', icao: 'VEBD', state: 'West Bengal', tier: 'Tier 3', lat: 26.6812, lon: 88.3286, area: 'Siliguri / Foothills', stay: [2000, 3300, 5300], hotels: ['Tea Valley Stay', 'Dooars Gateway Inn', 'Himalayan Foothill Lodge'], rating: ['4.1', '4.4', '4.7'] },
    { city: 'Udaipur', name: 'Maharana Pratap Airport', code: 'UDR', icao: 'VAUD', state: 'Rajasthan', tier: 'Tier 3', lat: 24.6177, lon: 73.8961, area: 'Lake Pichola', stay: [2400, 4200, 7400], hotels: ['Pichola Terrace Stay', 'Mewar Haveli', 'Aravalli Lake Palace'], rating: ['4.2', '4.6', '4.9'] },
    { city: 'Jodhpur', name: 'Jodhpur Airport', code: 'JDH', icao: 'VIJO', state: 'Rajasthan', tier: 'Tier 3', lat: 26.2511, lon: 73.0489, area: 'Ratanada', stay: [2000, 3400, 5800], hotels: ['Blue City Guesthouse', 'Mehrangarh View Inn', 'Marwar Courtyard'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'Ranchi', name: 'Birsa Munda Airport', code: 'IXR', icao: 'VERC', state: 'Jharkhand', tier: 'Tier 3', lat: 23.3143, lon: 85.3217, area: 'Kanke Road', stay: [1800, 2900, 4600], hotels: ['Chota Nagpur Stay', 'Kanke Lake Inn', 'Ranchi Residency'], rating: ['4.0', '4.3', '4.6'] },
    { city: 'Raipur', name: 'Swami Vivekananda Airport', code: 'RPR', icao: 'VERP', state: 'Chhattisgarh', tier: 'Tier 3', lat: 21.1804, lon: 81.7388, area: 'Naya Raipur', stay: [1800, 2900, 4600], hotels: ['Telibandha Stay', 'Central Avenue Inn', 'Raipur Courtyard'], rating: ['4.0', '4.3', '4.6'] },
    { city: 'Leh', name: 'Kushok Bakula Rimpochee', code: 'IXL', icao: 'VILH', state: 'Ladakh', tier: 'Tier 3', lat: 34.1359, lon: 77.5465, area: 'Changspa', stay: [2400, 3900, 6200], hotels: ['Changspa Mountain Stay', 'Indus Valley Lodge', 'Ladakh Heritage Retreat'], rating: ['4.2', '4.6', '4.8'] },
    { city: 'Port Blair', name: 'Veer Savarkar International', code: 'IXZ', icao: 'VOPB', state: 'Andaman & Nicobar', tier: 'Tier 3', lat: 11.6412, lon: 92.7297, area: 'Corbyn Cove', stay: [2500, 4200, 6800], hotels: ['Andaman Reef Stay', 'Corbyn Bay Villa', 'Emerald Island Resort'], rating: ['4.1', '4.5', '4.8'] },
    { city: 'Dehradun', name: 'Jolly Grant Airport', code: 'DED', icao: 'VIDN', state: 'Uttarakhand', tier: 'Tier 3', lat: 30.1897, lon: 78.1803, area: 'Rajpur Road', stay: [2000, 3400, 5600], hotels: ['Doon Valley Stay', 'Rajpur Pine House', 'Mussoorie Foothill Retreat'], rating: ['4.1', '4.5', '4.7'] },
    { city: 'Bhopal', name: 'Raja Bhoj Airport', code: 'BHO', icao: 'VABP', state: 'Madhya Pradesh', tier: 'Tier 3', lat: 23.2875, lon: 77.3374, area: 'Upper Lake', stay: [1900, 3100, 4900], hotels: ['Lakeview Stay', 'Shamla Hills Inn', 'Bhoj Courtyard'], rating: ['4.0', '4.4', '4.6'] },
    { city: 'Imphal', name: 'Bir Tikendrajit International', code: 'IMF', icao: 'VEIM', state: 'Manipur', tier: 'Tier 3', lat: 24.7600, lon: 93.8967, area: 'Thangal Bazar', stay: [1900, 3000, 4700], hotels: ['Loktak View Stay', 'Kangla Inn', 'Manipur Residency'], rating: ['4.0', '4.3', '4.6'] },
    { city: 'Vadodara', name: 'Vadodara Airport', code: 'BDQ', icao: 'VABO', state: 'Gujarat', tier: 'Tier 3', lat: 22.3362, lon: 73.2263, area: 'Alkapuri', stay: [1900, 3100, 4900], hotels: ['Alkapuri Stay', 'Sayaji Garden Inn', 'Baroda Courtyard'], rating: ['4.0', '4.4', '4.6'] },
  ];

  const INDIA_AIRLINES = [
    { icao: 'IGO', iata: '6E', name: 'IndiGo' },
    { icao: 'AIC', iata: 'AI', name: 'Air India' },
    { icao: 'AXB', iata: 'IX', name: 'Air India Express' },
    { icao: 'AKJ', iata: 'QP', name: 'Akasa Air' },
    { icao: 'SEJ', iata: 'SG', name: 'SpiceJet' },
    { icao: 'LLR', iata: '9I', name: 'Alliance Air' },
    { icao: 'SDG', iata: 'S5', name: 'Star Air' },
    { icao: 'FLY', iata: 'IC', name: 'Fly91' },
    { icao: 'VTI', iata: 'UK', name: 'Vistara' },
    { icao: 'UAE', iata: 'EK', name: 'Emirates' },
    { icao: 'QTR', iata: 'QR', name: 'Qatar Airways' },
    { icao: 'SIA', iata: 'SQ', name: 'Singapore Airlines' },
  ];

  function findAirport(query) {
    if (!query) return null;
    const norm = String(query).trim().toLowerCase();
    return (
      INDIA_AIRPORTS.find((a) => a.code.toLowerCase() === norm) ||
      INDIA_AIRPORTS.find((a) => a.icao.toLowerCase() === norm) ||
      INDIA_AIRPORTS.find((a) => a.city.toLowerCase() === norm) ||
      INDIA_AIRPORTS.find((a) => a.city.toLowerCase().includes(norm) || a.name.toLowerCase().includes(norm)) ||
      null
    );
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDurationMinutes(totalMinutes) {
    const mins = Math.max(45, Math.round(totalMinutes));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }

  function estimateIndiaRouteBundles(originAirport, destAirport) {
    const distance = originAirport && destAirport
      ? haversineKm(originAirport.lat, originAirport.lon, destAirport.lat, destAirport.lon)
      : 900;
    const baseFlightMins = Math.max(55, Math.round((distance / 720) * 60 + 35));
    const valueDuration = formatDurationMinutes(baseFlightMins + 150);
    const balancedDuration = distance > 1350 ? formatDurationMinutes(baseFlightMins + 70) : formatDurationMinutes(baseFlightMins + 15);
    const comfortDuration = formatDurationMinutes(baseFlightMins);
    const baseFare = Math.round((3200 + distance * 3.8) / 100) * 100;
    return {
      flight: [baseFare, Math.round((baseFare * 1.24) / 100) * 100, Math.round((baseFare * 1.56) / 100) * 100],
      duration: [valueDuration, balancedDuration, comfortDuration],
      stops: ['1 stop', distance > 1350 ? '1 stop' : 'Non-stop', 'Non-stop'],
    };
  }

  function getAddedFlights() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveAddedFlights(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors in restricted browsers.
    }
  }

  function addFlight(entry) {
    const origin = findAirport(entry.originCode || entry.originCity);
    const destination = findAirport(entry.destinationCode || entry.destinationCity);
    if (!origin || !destination) {
      throw new Error('Choose valid Indian origin and destination airports.');
    }
    if (origin.code === destination.code) {
      throw new Error('Origin and destination airports must be different.');
    }
    const list = getAddedFlights();
    const normalized = {
      id: entry.id || `flt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      flightNumber: String(entry.flightNumber || entry.callsign || 'CUSTOM').trim().toUpperCase(),
      callsign: String(entry.callsign || entry.flightNumber || '').trim().toUpperCase(),
      airline: String(entry.airline || 'IndiGo').trim(),
      originCity: origin.city,
      originCode: origin.code,
      destinationCity: destination.city,
      destinationCode: destination.code,
      departTime: String(entry.departTime || '09:30').trim(),
      arriveTime: String(entry.arriveTime || '11:45').trim(),
      duration: String(entry.duration || formatDurationMinutes((haversineKm(origin.lat, origin.lon, destination.lat, destination.lon) / 720) * 60 + 35)).trim(),
      stops: String(entry.stops || 'Non-stop').trim(),
      bag: entry.bag !== false,
      farePerPerson: Math.max(0, Number(entry.farePerPerson) || 0),
      sourceType: entry.sourceType === 'live-adsb' ? 'live-adsb' : 'custom',
      icao24: entry.icao24 ? String(entry.icao24).toLowerCase() : '',
      altitudeFt: entry.altitudeFt != null ? Number(entry.altitudeFt) : null,
      groundSpeedKts: entry.groundSpeedKts != null ? Number(entry.groundSpeedKts) : null,
      addedAt: entry.addedAt || new Date().toISOString(),
    };
    const next = [normalized, ...list.filter((item) => item.id !== normalized.id)].slice(0, 60);
    saveAddedFlights(next);
    return normalized;
  }

  function removeFlight(id) {
    const next = getAddedFlights().filter((item) => item.id !== id);
    saveAddedFlights(next);
    return next;
  }

  function clearFlights() {
    saveAddedFlights([]);
    return [];
  }

  function getFlightsForRoute(originCityOrCode, destCityOrCode) {
    const origin = findAirport(originCityOrCode);
    const dest = findAirport(destCityOrCode);
    if (!origin || !dest) return [];
    return getAddedFlights().filter(
      (f) => f.originCode === origin.code && f.destinationCode === dest.code
    );
  }

  global.TRIPSPLIT_INDIA = {
    INDIA_BOUNDS,
    INDIA_AIRPORTS,
    INDIA_AIRLINES,
    findAirport,
    haversineKm,
    formatDurationMinutes,
    estimateIndiaRouteBundles,
    getAddedFlights,
    addFlight,
    removeFlight,
    clearFlights,
    getFlightsForRoute,
  };
})(window);
