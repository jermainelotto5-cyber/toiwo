const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Admin booking service is not configured.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const configuredEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const configuredPassword = String(process.env.ADMIN_PASSWORD || '');

    if (!email || !password || email !== configuredEmail || password !== configuredPassword) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const propertyId = String(body.property_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(propertyId)) {
      return res.status(400).json({ error: 'A valid property_id is required.' });
    }

    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/bookings?property_id=eq.${propertyId}&select=*&order=created_at.desc`,
      { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }
    );
    const text = await response.text();
    if (!response.ok) return res.status(response.status).json({ error: 'Could not load reservations.', details: text });
    return res.status(200).json(JSON.parse(text));
  } catch (error) {
    console.error('Admin bookings API error:', error);
    return res.status(500).json({ error: error.message || 'Admin bookings service failed.' });
  }
};
