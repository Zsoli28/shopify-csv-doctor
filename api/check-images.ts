interface ImageCheckResult {
  url: string;
  ok: boolean;
  status: number | null;
  error?: string;
}

async function checkSingleImage(url: string): Promise<ImageCheckResult> {
  if (!/^https?:\/\//i.test(url)) {
    return { url, ok: false, status: null, error: 'Invalid URL scheme' };
  }

  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'ShopifyCSVDoctor/1.0' },
    });

    if (res.status === 405 || res.status === 403) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(5000),
        headers: {
          'User-Agent': 'ShopifyCSVDoctor/1.0',
          Range: 'bytes=0-0',
        },
      });
    }

    return {
      url,
      ok: res.ok,
      status: res.status,
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      url,
      ok: false,
      status: null,
      error: err instanceof Error ? err.message : 'Request failed',
    };
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as { urls?: unknown };
    if (!Array.isArray(body.urls)) {
      return Response.json({ error: 'urls must be an array' }, { status: 400 });
    }

    const uniqueUrls = Array.from(
      new Set(body.urls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0))
    ).slice(0, 50);

    const concurrency = 8;
    const results: ImageCheckResult[] = [];
    for (let i = 0; i < uniqueUrls.length; i += concurrency) {
      const batch = uniqueUrls.slice(i, i + concurrency);
      const batchResults = await Promise.all(batch.map(checkSingleImage));
      results.push(...batchResults);
    }

    return Response.json({
      checked: results.length,
      brokenCount: results.filter((r) => !r.ok).length,
      results,
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Invalid request' },
      { status: 500 }
    );
  }
}
