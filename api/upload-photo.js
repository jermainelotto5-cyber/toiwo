// /api/upload-photo.js — admin-only gallery photo upload.
// The browser sends the image as base64 plus the admin credentials; this
// function checks them and stores the file in the public property-photos
// bucket with the service key, so the browser never needs storage write rights.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://kzpdoxmooddkujtntvlf.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BUCKET = 'property-photos';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 3 * 1024 * 1024;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SERVICE_KEY) return res.status(500).json({ error: 'Photo upload is not configured (SUPABASE_SERVICE_ROLE_KEY missing).' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (email !== String(process.env.ADMIN_EMAIL || '').trim().toLowerCase() ||
        password !== String(process.env.ADMIN_PASSWORD || '')) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const contentType = String(body.contentType || '').toLowerCase();
    if (!ALLOWED_TYPES.includes(contentType)) {
      return res.status(400).json({ error: 'Only JPEG, PNG, WEBP or GIF images can be uploaded.' });
    }
    const base64 = String(body.base64 || '');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length) return res.status(400).json({ error: 'The image is empty.' });
    if (buffer.length > MAX_BYTES) return res.status(413).json({ error: 'Image is too large (max 3 MB). Please compress it and try again.' });

    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[contentType];
    const path = `gallery/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

    const uploadResponse = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': contentType,
        'Cache-Control': '3600',
        'x-upsert': 'false'
      },
      body: buffer
    });
    if (!uploadResponse.ok) {
      const details = await uploadResponse.text();
      return res.status(502).json({ error: 'Could not store the photo.', details });
    }

    return res.status(200).json({ url: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}` });
  } catch (error) {
    console.error('Photo upload error:', error);
    return res.status(500).json({ error: error.message || 'Photo upload failed.' });
  }
};
