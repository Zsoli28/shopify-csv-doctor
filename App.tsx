import React, { useState, useCallback, useEffect } from 'react';
import {
  Lock,
  Download,
  Copy,
  RefreshCw,
  AlertCircle,
  Check,
  Sparkles,
  Image as ImageIcon,
  Stethoscope,
  Wand2,
  ShieldCheck,
  Crown,
  FileSpreadsheet,
  Code2,
} from 'lucide-react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Button } from './components/Button';
import { Dropzone } from './components/Dropzone';
import { Toggle } from './components/Toggle';
import {
  decodeCsvBuffer,
  diagnoseShopifyCsv,
  autoFixShopifyCsv,
  heuristicMapHeaders,
  applyColumnMapping,
  SHOPIFY_PRODUCT_HEADERS,
  SAMPLE_BROKEN_SHOPIFY_CSV,
  type DecodedCsvResult,
  type DiagnosticResult,
  type CsvChange,
  type AutoFixOptions,
} from './lib/shopifyCsv';

type ActiveTab = 'diagnostics' | 'mapping' | 'images' | 'json';

interface ImageStatus {
  url: string;
  ok: boolean;
  status: number | null;
  error?: string;
}

const PRO_STORAGE_KEY = 'shopify_csv_doctor_pro_v1';

function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [decoded, setDecoded] = useState<DecodedCsvResult | null>(null);
  const [diag, setDiag] = useState<DiagnosticResult | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('diagnostics');
  const [isPretty, setIsPretty] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  // Pro state
  const [isPro, setIsPro] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRO_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [checkoutLoading, setCheckoutLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // AI Mapping state
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [aiMappingLoading, setAiMappingLoading] = useState<boolean>(false);

  // Image Checker state
  const [imageResults, setImageResults] = useState<ImageStatus[] | null>(null);
  const [imageCheckLoading, setImageCheckLoading] = useState<boolean>(false);

  // Auto-Fix & Diff Preview state (Reddit feedback feature)
  const [autoFixOptions, setAutoFixOptions] = useState<AutoFixOptions>({
    fixHandles: false, // Default false to protect existing Shopify handle matching per Reddit feedback
    fixPrices: true,
    trimWhitespace: true,
  });
  const [changePreview, setChangePreview] = useState<{
    fixedRows: Record<string, string>[];
    fixesApplied: number;
    changes: CsvChange[];
    csv: string;
  } | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);

  // Verify Stripe session on return from Checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    if (!sessionId) return;

    fetch(`/api/verify-session?session_id=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((data: { paid?: boolean }) => {
        if (data.paid) {
          setIsPro(true);
          try {
            localStorage.setItem(PRO_STORAGE_KEY, 'true');
          } catch {
            // ignore storage errors
          }
          setStatusMessage('Pro Lifetime unlocked! All Shopify CSV Doctor tools are ready.');
          window.history.replaceState({}, '', window.location.pathname);
        }
      })
      .catch(() => {
        // silent fallback
      });
  }, []);

  const processCsvText = useCallback((text: string, decodedMeta: DecodedCsvResult, baseName: string) => {
    const result = diagnoseShopifyCsv(text);
    if (result.headers.length === 0 && result.rows.length === 0) {
      setError('The CSV file appears to be empty.');
      return;
    }
    setDecoded(decodedMeta);
    setDiag(result);
    setFileName(baseName);
    setMapping(heuristicMapHeaders(result.headers));
    setImageResults(null);
    setActiveTab('diagnostics');
  }, []);

  const handleFileUpload = useCallback(
    async (file: File) => {
      setError(null);
      setStatusMessage(null);
      try {
        const buffer = await file.arrayBuffer();
        const decodedMeta = decodeCsvBuffer(buffer);
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        processCsvText(decodedMeta.text, decodedMeta, baseName);
      } catch (err) {
        setError(`Failed to read file: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    },
    [processCsvText]
  );

  const handleLoadSample = () => {
    setError(null);
    setStatusMessage(null);
    processCsvText(
      SAMPLE_BROKEN_SHOPIFY_CSV,
      { text: SAMPLE_BROKEN_SHOPIFY_CSV, hadBom: true, hadEncodingFix: false, detectedEncoding: 'UTF-8 (BOM stripped)' },
      'sample-broken-shopify-products'
    );
  };

  const handleUnlockPro = async () => {
    setCheckoutLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/checkout', { method: 'POST' });
      const data = (await res.json()) as { url?: string; error?: string; code?: string };
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setStatusMessage(data.error || 'Stripe Checkout is not configured yet.');
    } catch {
      setStatusMessage('Could not reach /api/checkout. Deploy on Vercel with STRIPE_SECRET_KEY to enable payments.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleRunAiMapping = async () => {
    if (!diag) return;
    if (!isPro) {
      handleUnlockPro();
      return;
    }
    setAiMappingLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/ai-map', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headers: diag.headers,
          sampleRows: diag.rows.slice(0, 5),
        }),
      });
      const data = (await res.json()) as { mapping?: Record<string, string>; error?: string };
      if (res.ok && data.mapping) {
        setMapping(data.mapping);
        setStatusMessage('AI column mapping applied! Review the columns below and export.');
      } else {
        setStatusMessage(data.error || 'AI mapping unavailable — using smart heuristic mapping.');
      }
    } catch {
      setStatusMessage('AI mapping endpoint unreachable — using local heuristic mapping.');
    } finally {
      setAiMappingLoading(false);
    }
  };

  const handleCheckImages = async () => {
    if (!diag) return;
    if (!isPro) {
      handleUnlockPro();
      return;
    }
    if (diag.imageUrls.length === 0) {
      setStatusMessage('No image URLs found in this CSV.');
      return;
    }
    setImageCheckLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/check-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: diag.imageUrls }),
      });
      const data = (await res.json()) as { results?: ImageStatus[]; error?: string };
      if (res.ok && data.results) {
        setImageResults(data.results);
      } else {
        setStatusMessage(data.error || 'Image check failed.');
      }
    } catch {
      setStatusMessage('Could not reach /api/check-images.');
    } finally {
      setImageCheckLoading(false);
    }
  };

  const handleDownloadFreeCleanCsv = () => {
    if (!diag) return;
    downloadTextFile(diag.cleanedCsv, `${fileName || 'cleaned'}-utf8.csv`, 'text/csv;charset=utf-8;');
  };

  const handleProAutoFixAndDownload = () => {
    if (!diag) return;
    if (!isPro) {
      handleUnlockPro();
      return;
    }
    const fixed = autoFixShopifyCsv(diag.headers, diag.rows, autoFixOptions);
    downloadTextFile(fixed.csv, `${fileName || 'shopify'}-fixed.csv`, 'text/csv;charset=utf-8;');
    setStatusMessage(`Auto-fixed ${fixed.fixesApplied} issues and downloaded clean Shopify CSV.`);
  };

  const handlePreviewChanges = () => {
    if (!diag) return;
    if (!isPro) {
      handleUnlockPro();
      return;
    }
    const result = autoFixShopifyCsv(diag.headers, diag.rows, autoFixOptions);
    setChangePreview(result);
    setShowPreviewModal(true);
  };

  const handleDownloadFromPreview = () => {
    if (!changePreview) return;
    downloadTextFile(changePreview.csv, `${fileName || 'shopify'}-cleaned-approved.csv`, 'text/csv;charset=utf-8;');
    setStatusMessage(`Approved and downloaded CSV with ${changePreview.fixesApplied} changes applied.`);
    setShowPreviewModal(false);
  };

  const handleExportMappedCsv = () => {
    if (!diag) return;
    if (!isPro) {
      handleUnlockPro();
      return;
    }
    const mapped = applyColumnMapping(diag.rows, mapping);
    const fixed = autoFixShopifyCsv(mapped.headers, mapped.rows);
    downloadTextFile(fixed.csv, `${fileName || 'shopify'}-mapped.csv`, 'text/csv;charset=utf-8;');
    setStatusMessage('Exported mapped & cleaned Shopify Product CSV.');
  };

  const handleCopyJson = () => {
    if (!diag) return;
    const text = JSON.stringify(diag.rows, null, isPretty ? 2 : 0);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownloadJson = () => {
    if (!diag) return;
    const text = JSON.stringify(diag.rows, null, isPretty ? 2 : 0);
    downloadTextFile(text, `${fileName || 'converted'}.json`, 'application/json');
  };

  const handleReset = () => {
    setDecoded(null);
    setDiag(null);
    setFileName('');
    setError(null);
    setImageResults(null);
    setStatusMessage(null);
  };

  const errorCount = diag ? diag.issues.filter((i) => i.severity === 'error').length : 0;
  const warningCount = diag ? diag.issues.filter((i) => i.severity === 'warning').length : 0;

  return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col items-center text-slate-900">
      <SpeedInsights />

      {/* Header */}
      <div className="w-full max-w-6xl mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 mb-1 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#008060] flex items-center justify-center text-white shadow-sm">
              <Stethoscope size={22} />
            </div>
            Shopify CSV Doctor &amp; Cleaner
          </h1>
          <p className="text-slate-500 text-sm md:text-base">
            Free UTF-8 &amp; header repair + pre-import Shopify error diagnostics, AI column mapping, and image checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white px-3.5 py-2 rounded-full shadow-sm border border-slate-200 flex items-center gap-2 text-xs md:text-sm font-medium text-slate-700">
            <Lock size={15} className="text-[#008060]" />
            <span>Client-Side Privacy</span>
          </div>

          {isPro ? (
            <div className="bg-emerald-50 text-[#008060] border border-emerald-200 px-3.5 py-2 rounded-full flex items-center gap-1.5 text-xs md:text-sm font-semibold">
              <Crown size={15} />
              <span>Pro Lifetime Active</span>
            </div>
          ) : (
            <Button onClick={handleUnlockPro} disabled={checkoutLoading} icon={<Crown size={16} />}>
              {checkoutLoading ? 'Opening Checkout...' : 'Unlock Pro — $29 Once'}
            </Button>
          )}
        </div>
      </div>

      {/* Status Notice */}
      {statusMessage && (
        <div className="w-full max-w-6xl mb-4 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between text-sm">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-emerald-700 font-medium hover:underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Card */}
      <div className="w-full max-w-6xl bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
        {!diag && (
          <div className="p-6 md:p-10">
            <Dropzone onFileAccepted={handleFileUpload} error={error} />

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100">
              <div className="text-sm text-slate-500">
                <strong className="text-slate-700">Free Lead Magnet:</strong> Auto-fixes broken UTF-8/BOM encoding, trims header spaces, and highlights Shopify import errors.
              </div>
              <Button variant="secondary" onClick={handleLoadSample} icon={<Sparkles size={16} />}>
                Load Sample Broken Shopify CSV
              </Button>
            </div>
          </div>
        )}

        {diag && (
          <div className="flex flex-col">
            {/* Top Diagnostic Summary Bar */}
            <div className="border-b border-slate-100 p-4 bg-slate-50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-semibold text-slate-800">{fileName}.csv</span>
                <span className="text-xs px-2.5 py-1 bg-slate-200 text-slate-700 rounded-full font-medium">
                  {diag.rows.length} rows · {diag.headers.length} cols
                </span>
                <span className="text-xs px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full font-medium flex items-center gap-1">
                  <ShieldCheck size={13} />
                  {decoded?.hadEncodingFix ? 'UTF-8 Repaired' : decoded?.hadBom ? 'BOM Stripped' : 'UTF-8 Clean'}
                  {diag.trimmedHeadersCount > 0 ? ` · ${diag.trimmedHeadersCount} headers trimmed` : ''}
                </span>
                {errorCount > 0 && (
                  <span className="text-xs px-2.5 py-1 bg-red-100 text-red-700 rounded-full font-semibold flex items-center gap-1">
                    <AlertCircle size={13} />
                    {errorCount} Errors
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="text-xs px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full font-medium">
                    {warningCount} Warnings
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleReset} variant="secondary" icon={<RefreshCw size={15} />}>
                  New File
                </Button>
                <Button onClick={handleDownloadFreeCleanCsv} variant="secondary" icon={<Download size={15} />}>
                  Download UTF-8 CSV (Free)
                </Button>
                <Button onClick={handlePreviewChanges} variant="secondary" icon={<Wand2 size={15} />}>
                  {isPro ? 'Review Fixes & Diff' : 'Pro Preview ($29)'}
                </Button>
                <Button onClick={handleProAutoFixAndDownload} variant="primary" icon={<Download size={15} />}>
                  {isPro ? 'Auto-Fix & Download' : 'Pro Auto-Fix ($29)'}
                </Button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="border-b border-slate-200 px-4 flex gap-1 bg-white overflow-x-auto">
              {[
                { id: 'diagnostics', label: `Diagnostics (${diag.issues.length})`, icon: <FileSpreadsheet size={15} /> },
                { id: 'mapping', label: 'AI Column Mapper (Pro)', icon: <Sparkles size={15} /> },
                { id: 'images', label: `Image URL Checker (${diag.imageUrls.length})`, icon: <ImageIcon size={15} /> },
                { id: 'json', label: 'JSON Preview', icon: <Code2 size={15} /> },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as ActiveTab)}
                  className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-[#008060] text-[#008060]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Diagnostic Preview */}
            {activeTab === 'diagnostics' && (
              <div className="p-4 md:p-6 space-y-4">
                {/* Reddit Feedback Auto-Fix Safety Panel */}
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-emerald-900 flex items-center gap-2">
                        <ShieldCheck size={16} className="text-[#008060]" />
                        Auto-Fix & Handle Protection Settings (Reddit Feedback)
                      </h3>
                      <p className="text-xs text-emerald-700 mt-0.5">
                        Product Handles are protected by default so Shopify matches existing products correctly without creating accidental duplicates.
                      </p>
                    </div>
                    <Button onClick={handlePreviewChanges} variant="primary" icon={<Wand2 size={14} />}>
                      Preview Changes & Diff
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-200">
                      <input
                        type="checkbox"
                        checked={autoFixOptions.trimWhitespace}
                        onChange={(e) => setAutoFixOptions({ ...autoFixOptions, trimWhitespace: e.target.checked })}
                        className="rounded text-[#008060] focus:ring-[#008060]"
                      />
                      Trim Whitespace & Headers
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-200">
                      <input
                        type="checkbox"
                        checked={autoFixOptions.fixPrices}
                        onChange={(e) => setAutoFixOptions({ ...autoFixOptions, fixPrices: e.target.checked })}
                        className="rounded text-[#008060] focus:ring-[#008060]"
                      />
                      Normalize Prices ($24,99 &rarr; 24.99)
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-amber-800 cursor-pointer bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                      <input
                        type="checkbox"
                        checked={autoFixOptions.fixHandles}
                        onChange={(e) => setAutoFixOptions({ ...autoFixOptions, fixHandles: e.target.checked })}
                        className="rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span>Auto-Slugify Handles ⚠️</span>
                    </label>
                  </div>
                </div>

                {diag.issues.length > 0 && (
                  <div className="bg-red-50/70 border border-red-200 rounded-xl p-4">
                    <h3 className="text-sm font-semibold text-red-900 mb-2 flex items-center gap-2">
                      <AlertCircle size={16} className="text-red-600" />
                      Detected Issues Before Shopify Import
                    </h3>
                    <ul className="space-y-1 text-xs md:text-sm text-red-800 max-h-40 overflow-auto">
                      {diag.issues.slice(0, 25).map((issue, idx) => (
                        <li key={idx}>
                          <span className="font-semibold">
                            {issue.row > 0 ? `Row ${issue.row}` : 'File'} [{issue.column}]:
                          </span>{' '}
                          {issue.message}
                        </li>
                      ))}
                      {diag.issues.length > 25 && (
                        <li className="italic text-red-600">...and {diag.issues.length - 25} more issues</li>
                      )}
                    </ul>
                  </div>
                )}

                <div className="border border-slate-200 rounded-xl overflow-auto max-h-[52vh]">
                  <table className="w-full text-left border-collapse text-xs md:text-sm">
                    <thead className="bg-slate-100 sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-2.5 border-b border-slate-200 text-slate-500 font-medium w-12">#</th>
                        {diag.headers.map((h) => (
                          <th key={h} className="px-3 py-2.5 border-b border-slate-200 font-semibold text-slate-700 whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {diag.rows.slice(0, 100).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50 border-b border-slate-100">
                          <td className="px-3 py-2 text-slate-400 font-mono">{rIdx + 1}</td>
                          {diag.headers.map((h) => {
                            const cellErr = diag.cellErrors[`${rIdx}:${h}`];
                            return (
                              <td
                                key={h}
                                title={cellErr || undefined}
                                className={`px-3 py-2 max-w-[240px] truncate ${
                                  cellErr
                                    ? 'bg-red-100 text-red-900 font-medium ring-1 ring-inset ring-red-400'
                                    : 'text-slate-700'
                                }`}
                              >
                                {row[h] || (cellErr ? <span className="italic text-red-600">empty</span> : '')}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tab 2: AI Column Mapping */}
            {activeTab === 'mapping' && (
              <div className="p-4 md:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <h3 className="font-semibold text-slate-900">Supplier CSV → Official Shopify Template</h3>
                    <p className="text-sm text-slate-500">
                      Automatically map any wholesale or supplier columns to Shopify Product CSV headers.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleRunAiMapping} disabled={aiMappingLoading} variant="secondary" icon={<Sparkles size={15} />}>
                      {aiMappingLoading ? 'Mapping...' : isPro ? 'Run AI Mapping' : 'Run AI Mapping (Pro)'}
                    </Button>
                    <Button onClick={handleExportMappedCsv} variant="primary" icon={<Download size={15} />}>
                      Export Shopify CSV
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {diag.headers.map((src) => (
                    <div key={src} className="flex items-center justify-between gap-3 p-3 border border-slate-200 rounded-lg bg-white">
                      <span className="text-sm font-medium text-slate-800 truncate" title={src}>
                        {src}
                      </span>
                      <select
                        value={mapping[src] || '__IGNORE__'}
                        onChange={(e) => setMapping((prev) => ({ ...prev, [src]: e.target.value }))}
                        className="text-sm border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-700 max-w-[220px]"
                      >
                        <option value="__IGNORE__">— Ignore Column —</option>
                        {SHOPIFY_PRODUCT_HEADERS.map((sh) => (
                          <option key={sh} value={sh}>
                            {sh}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Image URL Checker */}
            {activeTab === 'images' && (
              <div className="p-4 md:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <h3 className="font-semibold text-slate-900">Product Image URL Health Check</h3>
                    <p className="text-sm text-slate-500">
                      Found {diag.imageUrls.length} unique image URLs. Verify they return 200 OK before importing to Shopify.
                    </p>
                  </div>
                  <Button onClick={handleCheckImages} disabled={imageCheckLoading} icon={<ImageIcon size={15} />}>
                    {imageCheckLoading ? 'Checking URLs...' : isPro ? 'Check All Image URLs' : 'Check Image URLs (Pro)'}
                  </Button>
                </div>

                {imageResults && (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-[48vh] overflow-auto">
                    {imageResults.map((res) => (
                      <div key={res.url} className="p-3 flex items-center justify-between gap-4 text-sm">
                        <span className="truncate text-slate-700 font-mono text-xs">{res.url}</span>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                            res.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {res.ok ? `OK (${res.status})` : res.error || `Broken (${res.status ?? 'ERR'})`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: JSON Preview */}
            {activeTab === 'json' && (
              <div className="p-4 md:p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <Toggle label="Pretty Print" checked={isPretty} onChange={setIsPretty} />
                  <div className="flex gap-2">
                    <Button onClick={handleCopyJson} variant="secondary" icon={copied ? <Check size={15} /> : <Copy size={15} />}>
                      {copied ? 'Copied' : 'Copy JSON'}
                    </Button>
                    <Button onClick={handleDownloadJson} variant="primary" icon={<Download size={15} />}>
                      Download JSON
                    </Button>
                  </div>
                </div>
                <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 overflow-auto max-h-[50vh] text-xs md:text-sm font-mono text-slate-800">
                  {JSON.stringify(diag.rows.slice(0, 200), null, isPretty ? 2 : 0)}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Change Preview & Diff Modal */}
      {showPreviewModal && changePreview && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Wand2 size={20} className="text-[#008060]" />
                  Auto-Fix Change Preview & Diff Approval
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Reviewing {changePreview.fixesApplied} proposed changes before exporting your Shopify CSV.
                </p>
              </div>
              <button
                onClick={() => setShowPreviewModal(false)}
                className="text-slate-400 hover:text-slate-700 p-2 rounded-lg hover:bg-slate-200/60 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-800 flex items-start gap-2.5">
                <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Reddit Feedback Feature:</span> Product handles are {autoFixOptions.fixHandles ? 'being auto-slugified' : 'protected (unchanged to preserve Shopify product matching)'}. Review every change below.
                </div>
              </div>

              {changePreview.changes.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <Check size={40} className="mx-auto text-emerald-500 mb-2" />
                  <p className="font-medium text-slate-800">No fixes needed! Your CSV is already clean.</p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 text-xs font-semibold border-b border-slate-200">
                        <th className="p-3">Row</th>
                        <th className="p-3">Column</th>
                        <th className="p-3">Before (Original)</th>
                        <th className="p-3">After (Proposed Fix)</th>
                        <th className="p-3">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-mono">
                      {changePreview.changes.map((c, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="p-3 text-slate-500 font-semibold">#{c.row}</td>
                          <td className="p-3 font-medium text-slate-800">{c.column}</td>
                          <td className="p-3 text-red-600 bg-red-50/55 max-w-[150px] truncate" title={c.oldValue}>
                            {c.oldValue || '(empty)'}
                          </td>
                          <td className="p-3 text-emerald-700 bg-emerald-50/55 max-w-[150px] truncate font-semibold" title={c.newValue}>
                            {c.newValue}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-sans font-semibold ${
                              c.changeType === 'HANDLE' ? 'bg-amber-100 text-amber-800' :
                              c.changeType === 'PRICE' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {c.changeType}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                {changePreview.fixesApplied} total modifications ready.
              </span>
              <div className="flex gap-2">
                <Button onClick={() => setShowPreviewModal(false)} variant="secondary">
                  Cancel
                </Button>
                <Button onClick={handleDownloadFromPreview} variant="primary" icon={<Download size={15} />}>
                  Approve & Download Clean CSV
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-8 text-center text-slate-400 text-sm mb-4">
        <p className="mb-2">© {new Date().getFullYear()} Shopify CSV Doctor &amp; Cleaner.</p>
        <a
          href="mailto:szalaizso23@gmail.com?subject=Shopify Automation Inquiry"
          className="text-slate-500 hover:text-[#008060] transition-colors duration-200 font-medium border-b border-slate-300 hover:border-[#008060] pb-0.5"
        >
          Need custom Shopify automation? Hire the developer.
        </a>
      </footer>
    </div>
  );
}
