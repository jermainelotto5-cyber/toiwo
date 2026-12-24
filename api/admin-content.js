const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Admin content service is not configured.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (email !== String(process.env.ADMIN_EMAIL || '').trim().toLowerCase() ||
        password !== String(process.env.ADMIN_PASSWORD || '')) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const section = String(body.section || '').trim();
    if (!section || !body.content || typeof body.content !== 'object') {
      return res.status(400).json({ error: 'A content section and object are required.' });
    }

    const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };
    const existingResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/site_content?section=eq.${encodeURIComponent(section)}&select=section&limit=1`,
      { headers }
    );
    if (!existingResponse.ok) return res.status(502).json({ error: 'Could not read site content.' });
    const existing = await existingResponse.json();
    const payload = { section, content: body.content, updated_at: new Date().toISOString() };
    const response = existing[0]
      ? await fetch(`${SUPABASE_URL}/rest/v1/site_content?section=eq.${encodeURIComponent(section)}`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({ content: payload.content, updated_at: payload.updated_at })
        })
      : await fetch(`${SUPABASE_URL}/rest/v1/site_content`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify(payload)
        });

    const text = await response.text();
    if (!response.ok) return res.status(502).json({ error: 'Could not save site content.', details: text });
    const saved = JSON.parse(text);
    return res.status(200).json({ data: Array.isArray(saved) ? saved[0] : saved });
  } catch (error) {
    console.error('Admin content API error:', error);
    return res.status(500).json({ error: error.message || 'Admin content service failed.' });
  }
};
