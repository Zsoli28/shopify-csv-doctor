import Papa from 'papaparse';

export const SHOPIFY_PRODUCT_HEADERS = [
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
  'Variant Tax Code',
  'Cost per item',
  'Status',
] as const;

export type IssueSeverity = 'error' | 'warning';

export interface CsvIssue {
  row: number; // 1-based data row index (0 = file/header level)
  column: string;
  severity: IssueSeverity;
  code: 'MISSING_HANDLE' | 'INVALID_HANDLE' | 'INVALID_PRICE' | 'MISSING_TITLE' | 'PARSE_ERROR' | 'UNMAPPED_HEADERS';
  message: string;
}

export interface DecodedCsvResult {
  text: string;
  hadBom: boolean;
  hadEncodingFix: boolean;
  detectedEncoding: string;
}

export interface DiagnosticResult {
  headers: string[];
  originalHeaders: string[];
  trimmedHeadersCount: number;
  rows: Record<string, string>[];
  issues: CsvIssue[];
  cellErrors: Record<string, string>; // key: `${rowIndex}:${columnName}`
  imageUrls: string[];
  isShopifyFormat: boolean;
  unmappedHeaders: string[];
  cleanedCsv: string;
}

/**
 * Decodes an uploaded CSV ArrayBuffer into clean UTF-8 text.
 * Strips UTF-8 BOM and falls back to windows-1252 if invalid UTF-8 sequences are found.
 */
export function decodeCsvBuffer(buffer: ArrayBuffer): DecodedCsvResult {
  const bytes = new Uint8Array(buffer);
  let hadBom = false;
  let slice = bytes;

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    hadBom = true;
    slice = bytes.subarray(3);
  }

  let text: string;
  let hadEncodingFix = false;
  let detectedEncoding = 'UTF-8';

  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(slice);
  } catch {
    text = new TextDecoder('windows-1252').decode(slice);
    hadEncodingFix = true;
    detectedEncoding = 'Windows-1252 → UTF-8';
  }

  // Normalize CRLF/CR to LF
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return { text: normalized, hadBom, hadEncodingFix, detectedEncoding };
}

/**
 * Parses CSV text, trims extra whitespace from headers, and runs Shopify Product CSV diagnostics.
 */
export function diagnoseShopifyCsv(csvText: string): DiagnosticResult {
  const rawPreview = Papa.parse<string[]>(csvText, {
    header: false,
    skipEmptyLines: true,
    preview: 1,
  });
  const originalHeaders = (rawPreview.data[0] || []).map((h) => String(h ?? ''));
  let trimmedHeadersCount = 0;

  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header: string) => {
      const trimmed = header.trim();
      if (trimmed !== header) trimmedHeadersCount++;
      return trimmed;
    },
  });

  const headers = parsed.meta.fields || [];
  const rows = (parsed.data || []).map((row) => {
    const cleanRow: Record<string, string> = {};
    for (const h of headers) {
      cleanRow[h] = row[h] !== undefined && row[h] !== null ? String(row[h]) : '';
    }
    return cleanRow;
  });

  const issues: CsvIssue[] = [];
  const cellErrors: Record<string, string> = {};

  // Surface PapaParse quote / field mismatch errors
  for (const err of parsed.errors || []) {
    const rowNum = typeof err.row === 'number' ? err.row + 1 : 0;
    const col = headers[0] || 'CSV';
    issues.push({
      row: rowNum,
      column: col,
      severity: 'error',
      code: 'PARSE_ERROR',
      message: `${err.code || 'ParseError'}: ${err.message}`,
    });
    if (rowNum > 0) {
      cellErrors[`${rowNum - 1}:${col}`] = err.message;
    }
  }

  const shopifySet = new Set<string>(SHOPIFY_PRODUCT_HEADERS);
  const unmappedHeaders = headers.filter((h) => h && !shopifySet.has(h));
  const hasHandleCol = headers.includes('Handle');
  const hasTitleCol = headers.includes('Title');
  const isShopifyFormat = hasHandleCol || headers.includes('Variant Price') || headers.includes('Variant SKU');

  if (!isShopifyFormat && headers.length > 0) {
    issues.push({
      row: 0,
      column: headers[0],
      severity: 'warning',
      code: 'UNMAPPED_HEADERS',
      message: `This looks like a supplier/custom CSV (${unmappedHeaders.length} non-Shopify columns). Use AI Column Mapping to convert it to Shopify format.`,
    });
  }

  const seenHandles = new Set<string>();
  const imageUrlSet = new Set<string>();

  rows.forEach((row, idx) => {
    const rowNum = idx + 1;

    if (hasHandleCol) {
      const handle = (row['Handle'] || '').trim();
      if (!handle) {
        const msg = 'Missing Handle (required by Shopify on every row)';
        issues.push({ row: rowNum, column: 'Handle', severity: 'error', code: 'MISSING_HANDLE', message: msg });
        cellErrors[`${idx}:Handle`] = msg;
      } else if (/[^a-z0-9-_]/.test(handle)) {
        const msg = 'Invalid Handle (use lowercase letters, numbers, and hyphens only)';
        issues.push({ row: rowNum, column: 'Handle', severity: 'warning', code: 'INVALID_HANDLE', message: msg });
        cellErrors[`${idx}:Handle`] = msg;
      } else {
        if (hasTitleCol && !seenHandles.has(handle) && !(row['Title'] || '').trim()) {
          const msg = 'First row for this Handle is missing a Title';
          issues.push({ row: rowNum, column: 'Title', severity: 'warning', code: 'MISSING_TITLE', message: msg });
          cellErrors[`${idx}:Title`] = msg;
        }
        seenHandles.add(handle);
      }
    }

    for (const priceCol of ['Variant Price', 'Variant Compare At Price']) {
      if (headers.includes(priceCol)) {
        const rawVal = (row[priceCol] || '').trim();
        if (rawVal && !/^\d+(\.\d{1,2})?$/.test(rawVal)) {
          const msg = `Invalid ${priceCol} ("${rawVal}") — must be a plain number like 19.99`;
          issues.push({ row: rowNum, column: priceCol, severity: 'error', code: 'INVALID_PRICE', message: msg });
          cellErrors[`${idx}:${priceCol}`] = msg;
        }
      }
    }

    for (const imgCol of ['Image Src', 'Variant Image']) {
      const url = (row[imgCol] || '').trim();
      if (url && /^https?:\/\//i.test(url)) {
        imageUrlSet.add(url);
      }
    }
  });

  // Also collect any URL-looking values from common supplier image columns if not Shopify format
  if (imageUrlSet.size === 0) {
    const imgCandidates = headers.filter((h) => /img|image|photo|pic|thumbnail/i.test(h));
    for (const row of rows) {
      for (const col of imgCandidates) {
        const url = (row[col] || '').trim();
        if (url && /^https?:\/\//i.test(url)) {
          imageUrlSet.add(url);
        }
      }
    }
  }

  const cleanedCsv = Papa.unparse({ fields: headers, data: rows });

  return {
    headers,
    originalHeaders,
    trimmedHeadersCount,
    rows,
    issues,
    cellErrors,
    imageUrls: Array.from(imageUrlSet),
    isShopifyFormat,
    unmappedHeaders,
    cleanedCsv,
  };
}

function slugifyHandle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizePrice(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Remove currency symbols and spaces
  let cleaned = trimmed.replace(/[^0-9.,-]/g, '');
  // Convert European comma decimal (e.g., 19,99) to dot
  if (/^\d+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num.toFixed(2) : trimmed;
}

export interface CsvChange {
  row: number; // 1-based data row
  column: string;
  oldValue: string;
  newValue: string;
  changeType: 'HANDLE' | 'PRICE' | 'WHITESPACE';
  description: string;
}

export interface AutoFixOptions {
  fixHandles: boolean;
  fixPrices: boolean;
  trimWhitespace: boolean;
}

/**
 * Pro Auto-Fix: generates missing Handles, normalizes prices, trims cell values, and tracks all changes for Diff Preview.
 */
export function autoFixShopifyCsv(
  headers: string[],
  rows: Record<string, string>[],
  options: AutoFixOptions = { fixHandles: true, fixPrices: true, trimWhitespace: true }
): {
  fixedRows: Record<string, string>[];
  fixesApplied: number;
  changes: CsvChange[];
  csv: string;
} {
  const changes: CsvChange[] = [];
  let fixesApplied = 0;
  let lastHandle = '';

  const fixedRows = rows.map((row, idx) => {
    const rowNum = idx + 1;
    const next: Record<string, string> = { ...row };

    // 1. Whitespace trimming
    if (options.trimWhitespace) {
      for (const h of headers) {
        const val = row[h] ?? '';
        const trimmed = val.trim();
        if (trimmed !== val) {
          changes.push({
            row: rowNum,
            column: h,
            oldValue: val,
            newValue: trimmed,
            changeType: 'WHITESPACE',
            description: `Trimmed whitespace in "${h}"`,
          });
          fixesApplied++;
          next[h] = trimmed;
        }
      }
    }

    // 2. Handle fixing / generation
    if (options.fixHandles && headers.includes('Handle')) {
      const currentHandle = next['Handle'] ?? '';
      const title = next['Title'] ?? '';
      let newHandle = currentHandle;

      if (!currentHandle.trim()) {
        const fromTitle = title ? slugifyHandle(title) : '';
        newHandle = fromTitle || lastHandle || `product-${rowNum}`;
        changes.push({
          row: rowNum,
          column: 'Handle',
          oldValue: currentHandle,
          newValue: newHandle,
          changeType: 'HANDLE',
          description: `Generated missing Handle from Title / sequence`,
        });
        fixesApplied++;
      } else {
        const slugged = slugifyHandle(currentHandle);
        if (slugged && slugged !== currentHandle) {
          newHandle = slugged;
          changes.push({
            row: rowNum,
            column: 'Handle',
            oldValue: currentHandle,
            newValue: newHandle,
            changeType: 'HANDLE',
            description: `Normalized Handle to lowercase kebab-case`,
          });
          fixesApplied++;
        }
      }
      next['Handle'] = newHandle;
      lastHandle = newHandle;
    }

    // 3. Price normalization
    if (options.fixPrices) {
      for (const priceCol of ['Variant Price', 'Variant Compare At Price']) {
        if (headers.includes(priceCol) && next[priceCol]) {
          const raw = next[priceCol];
          const norm = normalizePrice(raw);
          if (norm !== raw) {
            changes.push({
              row: rowNum,
              column: priceCol,
              oldValue: raw,
              newValue: norm,
              changeType: 'PRICE',
              description: `Normalized ${priceCol} ("${raw}" -> "${norm}")`,
            });
            fixesApplied++;
            next[priceCol] = norm;
          }
        }
      }
    }

    return next;
  });

  return {
    fixedRows,
    fixesApplied,
    changes,
    csv: Papa.unparse({ fields: headers, data: fixedRows }),
  };
}

/**
 * Applies a column mapping (sourceHeader -> shopifyHeader) to transform a supplier CSV into Shopify format.
 */
export function applyColumnMapping(
  rows: Record<string, string>[],
  mapping: Record<string, string>
): { headers: string[]; rows: Record<string, string>[]; csv: string } {
  const targetHeaders = Array.from(
    new Set(
      Object.values(mapping).filter((v) => v && v !== '__IGNORE__')
    )
  );

  // Ensure Handle and Title come first if present
  targetHeaders.sort((a, b) => {
    const ia = SHOPIFY_PRODUCT_HEADERS.indexOf(a as typeof SHOPIFY_PRODUCT_HEADERS[number]);
    const ib = SHOPIFY_PRODUCT_HEADERS.indexOf(b as typeof SHOPIFY_PRODUCT_HEADERS[number]);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });

  const mappedRows = rows.map((row) => {
    const out: Record<string, string> = {};
    for (const th of targetHeaders) out[th] = '';
    for (const [src, dst] of Object.entries(mapping)) {
      if (dst && dst !== '__IGNORE__' && row[src] !== undefined) {
        out[dst] = String(row[src]).trim();
      }
    }
    return out;
  });

  return {
    headers: targetHeaders,
    rows: mappedRows,
    csv: Papa.unparse({ fields: targetHeaders, data: mappedRows }),
  };
}

/**
 * Heuristic fallback mapping when AI API key isn't configured or for instant preview.
 */
export function heuristicMapHeaders(sourceHeaders: string[]): Record<string, string> {
  const rules: [RegExp, string][] = [
    [/^(handle|slug|url_key)$/i, 'Handle'],
    [/^(title|name|product_name|product title|item_name)$/i, 'Title'],
    [/^(body|description|desc|product_description|body_html)$/i, 'Body (HTML)'],
    [/^(vendor|brand|manufacturer|supplier)$/i, 'Vendor'],
    [/^(type|category|product_type)$/i, 'Type'],
    [/^(tags|keywords)$/i, 'Tags'],
    [/^(sku|variant_sku|item_sku|code)$/i, 'Variant SKU'],
    [/^(price|variant_price|retail_price|cost|unit_price)$/i, 'Variant Price'],
    [/^(compare_at_price|msrp|original_price|list_price)$/i, 'Variant Compare At Price'],
    [/^(qty|quantity|stock|inventory|variant_inventory_qty)$/i, 'Variant Inventory Qty'],
    [/^(weight|grams|variant_grams)$/i, 'Variant Grams'],
    [/^(barcode|upc|ean|gtin)$/i, 'Variant Barcode'],
    [/^(image|image_src|image_url|img|photo|picture)$/i, 'Image Src'],
    [/^(status|state)$/i, 'Status'],
  ];

  const mapping: Record<string, string> = {};
  for (const h of sourceHeaders) {
    const exact = SHOPIFY_PRODUCT_HEADERS.find((sh) => sh.toLowerCase() === h.trim().toLowerCase());
    if (exact) {
      mapping[h] = exact;
      continue;
    }
    const matched = rules.find(([re]) => re.test(h.trim()));
    mapping[h] = matched ? matched[1] : '__IGNORE__';
  }
  return mapping;
}

export const SAMPLE_BROKEN_SHOPIFY_CSV = ` Handle ,Title,Vendor,Variant SKU,Variant Price ,Image Src,Status
,"Organic Cotton T-Shirt",EcoWear,ECO-001,"$24,99",https://cdn.shopify.com/s/files/1/0533/2089/files/placeholder-images-product-1_large.png,active
organic-cotton-tshirt,,EcoWear,ECO-002,24.99,https://example.com/broken-image-404.jpg,active
"Broken Quote Hoodie",CoolHoodie,UrbanBrand,URB-101,invalid_price,https://cdn.shopify.com/s/files/1/0533/2089/files/placeholder-images-product-2_large.png,draft`;
