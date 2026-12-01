import type { VercelRequest, VercelResponse } from '@vercel/node';
import app from '../../backend.ts';

// Give authentication requests an explicit Vercel route instead of relying
// on the root catch-all function. Express receives the exact route it defines.
export default function handler(req: VercelRequest, res: VercelResponse) {
  const pathname = (req.url || '').split('?')[0];
  const endpoint = pathname.split('/').filter(Boolean).pop();

  if (endpoint !== 'register' && endpoint !== 'login' && endpoint !== 'me' && endpoint !== 'profile') {
    res.status(404).json({ error: 'Authentication endpoint not found.' });
    return;
  }

  req.url = `/api/auth/${endpoint}`;
  return app(req, res);
}
