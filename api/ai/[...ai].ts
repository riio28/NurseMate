import app from '../../backend.ts';

// Explicit Vercel route for AI endpoints.
export default function handler(req: any, res: any) {
  const pathname = (req.url || '').split('?')[0];
  const endpoint = pathname.split('/').filter(Boolean).pop();

  if (!['nurse', 'therapist'].includes(endpoint)) {
    res.status(404).json({ error: 'AI endpoint not found.' });
    return;
  }

  req.url = `/api/ai/${endpoint}`;
  return app(req, res);
}
