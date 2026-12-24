const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Booking service is not configured.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const required = ['guest_name', 'guest_email', 'check_in', 'check_out', 'num_guests'];
    const missing = required.filter(key => !body[key]);
    if (missing.length) return res.status(400).json({ error: 'Missing required booking fields.', missing });
    if (new Date(body.check_out) <= new Date(body.check_in)) return res.status(400).json({ error: 'Check-out must be after check-in.' });
    if (Number(body.num_guests) < 1 || Number(body.num_guests) > 8) return res.status(400).json({ error: 'Guest count must be between 1 and 8.' });
    let propertyId = body.property_id || process.env.DEFAULT_PROPERTY_ID;
    if (propertyId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(propertyId))) propertyId = null;
    if (!propertyId) {
      const propertyResponse = await fetch(SUPABASE_URL + '/rest/v1/properties?select=id&limit=1', { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY } });
      const properties = await propertyResponse.json();
      propertyId = properties && properties[0] && properties[0].id;
    }
    if (!propertyId) propertyId = '8156fa77-dd4b-4af5-ab19-646920f7a3ca';
    const headers = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY };
    const overlapQuery = new URLSearchParams({
      select: 'id,check_in,check_out',
      property_id: `eq.${propertyId}`,
      check_in: `lt.${body.check_out}`,
      check_out: `gt.${body.check_in}`,
      limit: '1'
    });
    const overlapResponse = await fetch(`${SUPABASE_URL}/rest/v1/bookings?${overlapQuery}`, { headers });
    if (!overlapResponse.ok) {
      const overlapError = await overlapResponse.text();
      throw new Error(`Could not verify availability: ${overlapError}`);
    }
    const overlappingBookings = await overlapResponse.json();
    if (overlappingBookings.length > 0) {
      return res.status(409).json({
        error: 'These dates are no longer available. Please choose different dates.',
        code: 'DATES_UNAVAILABLE'
      });
    }

    const blockedQuery = new URLSearchParams({
      select: 'id,blocked_date',
      property_id: `eq.${propertyId}`,
      limit: '1'
    });
    blockedQuery.append('blocked_date', `gte.${body.check_in}`);
    blockedQuery.append('blocked_date', `lt.${body.check_out}`);
    const blockedResponse = await fetch(`${SUPABASE_URL}/rest/v1/blocked_dates?${blockedQuery}`, { headers });
    if (!blockedResponse.ok) {
      const blockedError = await blockedResponse.text();
      throw new Error(`Could not verify blocked dates: ${blockedError}`);
    }
    const blockedDates = await blockedResponse.json();
    if (blockedDates.length > 0) {
      return res.status(409).json({
        error: 'These dates are blocked. Please choose different dates.',
        code: 'DATES_UNAVAILABLE'
      });
    }

    const response = await fetch(SUPABASE_URL + '/rest/v1/bookings', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ property_id: propertyId, guest_name: String(body.guest_name).slice(0,255), email: String(body.guest_email).slice(0,255), phone: body.guest_phone ? String(body.guest_phone).slice(0,20) : '', check_in: body.check_in, check_out: body.check_out, total_price: Number(body.total_price || 0), payment_status: 'pending', currency: 'USD' }) });
    const text = await response.text(); let data; try { data = JSON.parse(text); } catch { data = { error: text }; }
    if (!response.ok) return res.status(response.status).json({ error: data && (data.message || data.error) || 'Could not create booking.', details: data });
    const savedBooking = Array.isArray(data) ? data[0] : data;
    return res.status(201).json({
      ...savedBooking,
      guest_email: String(body.guest_email).slice(0, 255),
      guest_phone: body.guest_phone ? String(body.guest_phone).slice(0, 20) : '',
      num_guests: Number(body.num_guests),
      special_requests: body.special_requests || '',
      status: 'pending'
    });
  } catch (error) { return res.status(500).json({ error: error.message || 'Booking service failed.' }); }
};
