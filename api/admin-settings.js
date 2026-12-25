const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Columns of `properties` the admin page may change.
const PROPERTY_FIELDS = ['name', 'location', 'description', 'price_per_night', 'max_guests', 'bedrooms', 'beds', 'bathrooms', 'amenities', 'host_phone', 'host_whatsapp', 'host_email'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Admin settings service is not configured.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (
      !email ||
      !password ||
      email !== String(process.env.ADMIN_EMAIL || '').trim().toLowerCase() ||
      password !== String(process.env.ADMIN_PASSWORD || '')
    ) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const propertyId = String(body.property_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(propertyId)) {
      return res.status(400).json({ error: 'A valid property_id is required.' });
    }

    const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

    if (body.property_updates && typeof body.property_updates === 'object') {
      const changes = Object.fromEntries(Object.entries(body.property_updates).filter(([key]) => PROPERTY_FIELDS.includes(key)));
      if (!Object.keys(changes).length) return res.status(400).json({ error: 'No property details to save.' });
      const propertyResponse = await fetch(`${SUPABASE_URL}/rest/v1/properties?id=eq.${propertyId}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ ...changes, updated_at: new Date().toISOString() })
      });
      const propertyText = await propertyResponse.text();
      if (!propertyResponse.ok) return res.status(502).json({ error: 'Could not save property details.', details: propertyText });
      const savedProperty = JSON.parse(propertyText)[0];
      if (!savedProperty) return res.status(404).json({ error: 'Property not found.' });
      return res.status(200).json({ data: savedProperty });
    }

    const existingResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/admin_settings?property_id=eq.${propertyId}&select=*&limit=1`,
      { headers }
    );
    if (!existingResponse.ok) return res.status(502).json({ error: 'Could not read admin settings.' });
    const existing = await existingResponse.json();
    const updates = body.updates && typeof body.updates === 'object' ? body.updates : null;

    if (!updates) return res.status(200).json({ data: existing[0] || null });

    const payload = { ...updates, updated_at: new Date().toISOString() };
    const response = existing[0]
      ? await fetch(`${SUPABASE_URL}/rest/v1/admin_settings?id=eq.${existing[0].id}`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        })
      : await fetch(`${SUPABASE_URL}/rest/v1/admin_settings`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({ property_id: propertyId, ...payload })
        });

    const text = await response.text();
    if (!response.ok) return res.status(502).json({ error: 'Could not save admin settings.', details: text });
    const saved = JSON.parse(text);
    return res.status(200).json({ data: Array.isArray(saved) ? saved[0] : saved });
  } catch (error) {
    console.error('Admin settings API error:', error);
    return res.status(500).json({ error: error.message || 'Admin settings service failed.' });
  }
};
