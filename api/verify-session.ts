export async function GET(request: Request): Promise<Response> {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return Response.json({ paid: false, code: 'MISSING_STRIPE_KEY' }, { status: 503 });
  }

  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session_id');
  if (!sessionId) {
    return Response.json({ paid: false, error: 'Missing session_id' }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: { Authorization: `Bearer ${stripeKey}` },
      }
    );
    const data = (await res.json()) as { payment_status?: string; status?: string };
    const paid = res.ok && data.payment_status === 'paid';
    return Response.json({ paid, status: data.payment_status || data.status || 'unknown' });
  } catch (err) {
    return Response.json(
      { paid: false, error: err instanceof Error ? err.message : 'Verification failed' },
      { status: 500 }
    );
  }
}
