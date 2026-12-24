const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Admin booking service is not configured.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (
      email !== String(process.env.ADMIN_EMAIL || '').trim().toLowerCase() ||
      password !== String(process.env.ADMIN_PASSWORD || '')
    ) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const bookingId = String(body.booking_id || '');
    const status = String(body.status || '');
    if (!/^[0-9a-f-]{36}$/i.test(bookingId) || !['confirmed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'A valid booking and status are required.' });
    }

    const headers = {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    };
    // The live schema has no cancellation/status column. Delete cancelled
    // reservations so the availability query immediately releases the dates.
    const response = status === 'cancelled'
      ? await fetch(`${SUPABASE_URL}/rest/v1/bookings?id=eq.${bookingId}`, {
          method: 'DELETE',
          headers
        })
      : await fetch(`${SUPABASE_URL}/rest/v1/bookings?id=eq.${bookingId}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ payment_status: 'paid' })
        });
    const text = await response.text();
    if (!response.ok) return res.status(response.status).json({ error: 'Could not update reservation.', details: text });
    const rows = JSON.parse(text);
    return res.status(200).json({ booking: rows[0] || null, status, released: status === 'cancelled' });
  } catch (error) {
    console.error('Admin booking status API error:', error);
    return res.status(500).json({ error: error.message || 'Admin booking status service failed.' });
  }
};
