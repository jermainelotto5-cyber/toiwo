const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Availability service is not configured.' });

  const propertyId = String(req.query?.property_id || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(propertyId)) {
    return res.status(400).json({ error: 'A valid property_id is required.' });
  }

  try {
    const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };
    const [bookingsResponse, blockedResponse] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/bookings?property_id=eq.${propertyId}&select=check_in,check_out`, { headers }),
      fetch(`${SUPABASE_URL}/rest/v1/blocked_dates?property_id=eq.${propertyId}&select=blocked_date,date`, { headers })
    ]);

    if (!bookingsResponse.ok || !blockedResponse.ok) {
      throw new Error('Could not load availability from Supabase.');
    }

    return res.status(200).json({
      bookings: await bookingsResponse.json(),
      blockedDates: await blockedResponse.json()
    });
  } catch (error) {
    console.error('Availability API error:', error);
    return res.status(502).json({ error: error.message || 'Availability service failed.' });
  }
};
