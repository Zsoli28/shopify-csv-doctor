const SHOPIFY_TARGET_COLUMNS = [
  'Handle',
  'Title',
  'Body (HTML)',
  'Vendor',
  'Product Category',
  'Type',
  'Tags',
  'Published',
  'Option1 Name',
  'Option1 Value',
  'Option2 Name',
  'Option2 Value',
  'Option3 Name',
  'Option3 Value',
  'Variant SKU',
  'Variant Grams',
  'Variant Inventory Tracker',
  'Variant Inventory Qty',
  'Variant Inventory Policy',
  'Variant Fulfillment Service',
  'Variant Price',
  'Variant Compare At Price',
  'Variant Requires Shipping',
  'Variant Taxable',
  'Variant Barcode',
  'Image Src',
  'Image Position',
  'Image Alt Text',
  'Gift Card',
  'SEO Title',
  'SEO Description',
  'Variant Image',
  'Variant Weight Unit',
  'Cost per item',
  'Status',
];

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as {
      headers?: unknown;
      sampleRows?: unknown;
    };

    if (!Array.isArray(body.headers) || body.headers.length === 0) {
      return Response.json({ error: 'headers array is required' }, { status: 400 });
    }

    const headers = body.headers.map(String);
    const sampleRows = Array.isArray(body.sampleRows) ? body.sampleRows.slice(0, 5) : [];

    const geminiKey = process.env.GEMINI_API_KEY;
    const gatewayKey = process.env.AI_GATEWAY_API_KEY;

    if (!geminiKey && !gatewayKey) {
      return Response.json(
        {
          code: 'MISSING_AI_KEY',
          error: 'GEMINI_API_KEY or AI_GATEWAY_API_KEY is not configured on Vercel.',
        },
        { status: 503 }
      );
    }

    const prompt = `You are a Shopify Product CSV expert. Map each source CSV column to the closest official Shopify Product CSV column, or "__IGNORE__" if it does not match any Shopify column.

Official Shopify columns:
${SHOPIFY_TARGET_COLUMNS.join(', ')}

Source headers:
${JSON.stringify(headers)}

Sample rows:
${JSON.stringify(sampleRows)}

Return ONLY valid JSON with this exact shape (no markdown fences):
{"mapping": {"<sourceHeader>": "<shopifyColumnOr__IGNORE__>"}}`;

    let rawText = '';

    if (gatewayKey) {
      const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gatewayKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'google/gemini-2.5-flash',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0,
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return Response.json({ error: `AI Gateway error: ${errText}` }, { status: 502 });
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      rawText = data.choices?.[0]?.message?.content || '';
    } else if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0,
              responseMimeType: 'application/json',
            },
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        return Response.json({ error: `Gemini API error: ${errText}` }, { status: 502 });
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }

    const cleanedJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanedJson) as { mapping?: Record<string, string> };

    return Response.json({
      mapping: parsed.mapping || {},
      source: gatewayKey ? 'ai-gateway' : 'gemini',
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'AI mapping failed' },
      { status: 500 }
    );
  }
}
