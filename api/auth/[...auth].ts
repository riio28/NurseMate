import app from '../../backend.ts';

// Explicit Vercel route for authentication endpoints.
export default function handler(req: any, res: any) {
  const pathname = (req.url || '').split('?')[0];
  const endpoint = pathname.split('/').filter(Boolean).pop();

  if (!['register', 'login', 'me', 'profile'].includes(endpoint)) {
    res.status(404).json({ error: 'Authentication endpoint not found.' });
    return;
  }

  req.url = `/api/auth/${endpoint}`;
  return app(req, res);
}
