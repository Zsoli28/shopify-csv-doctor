export async function POST(request: Request): Promise<Response> {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return Response.json(
      {
        code: 'MISSING_STRIPE_KEY',
        error: 'STRIPE_SECRET_KEY is not configured in Vercel environment variables.',
      },
      { status: 503 }
    );
  }

  try {
    const origin = request.headers.get('origin') || 'https://csv-to-json-converter-beta.vercel.app';
    const params = new URLSearchParams();
    params.append('mode', 'payment');
    params.append('success_url', `${origin}/?session_id={CHECKOUT_SESSION_ID}`);
    params.append('cancel_url', `${origin}/?canceled=1`);
    params.append('line_items[0][quantity]', '1');
    params.append('line_items[0][price_data][currency]', 'usd');
    params.append('line_items[0][price_data][unit_amount]', '2900');
    params.append('line_items[0][price_data][product_data][name]', 'Shopify CSV Doctor Pro (Lifetime)');
    params.append(
      'line_items[0][price_data][product_data][description]',
      'Lifetime access to AI Column Mapping, Image URL Checker, and 1-Click Shopify CSV Auto-Fix.'
    );

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = (await res.json()) as { url?: string; error?: { message?: string } };
    if (!res.ok || !data.url) {
      return Response.json(
        { error: data.error?.message || 'Failed to create Stripe Checkout session' },
        { status: 502 }
      );
    }

    return Response.json({ url: data.url });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Checkout error' },
      { status: 500 }
    );
  }
}
