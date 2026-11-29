'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  FileText,
  Copy,
  Download,
  CheckCircle2,
  XCircle,
  Shield,
  Calendar,
  AlertTriangle,
  Clock,
  Send,
  ExternalLink,
  History,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';
import type { Marketplace, Order, ReturnRecord, SubmittedClaimRecord } from '@/types';

const PORTAL_URLS: Record<Marketplace, string> = {
  amazon: 'https://sellercentral.amazon.in/',
  flipkart: 'https://seller.flipkart.com/',
  meesho: 'https://supplier.meesho.com/',
};

function getReasonCode(marketplace: Marketplace, verdict: string): string {
  if (marketplace === 'amazon') {
    if (verdict === 'Suspected Swap') return 'SAFE-T-DIFF-ITEM (Different item returned than shipped)';
    if (verdict === 'Missing Tag / Visible Wear') return 'SAFE-T-USED-DMG (Returned in used / unsaleable condition)';
    return 'SAFE-T-EMPTY-BOX (Empty box / missing item or accessories)';
  }
  if (marketplace === 'flipkart') {
    if (verdict === 'Suspected Swap') return 'SPF-WRONG-ITEM (Wrong product received in return)';
    if (verdict === 'Missing Tag / Visible Wear') return 'SPF-TAMPERED-USED (Brand tag missing / item worn)';
    return 'SPF-MISSING-CONTENTS (Missing product / short weight)';
  }
  if (verdict === 'Suspected Swap') return 'MEESHO-RTO-WRONG-PRODUCT';
  if (verdict === 'Missing Tag / Visible Wear') return 'MEESHO-RETURN-USED-NO-TAG';
  return 'MEESHO-EMPTY-PARCEL-WEIGHT-MISMATCH';
}

function generateClaimText(
  orderId: string,
  awbId: string,
  marketplace: Marketplace,
  skuName: string,
  verdict: string,
  dispatchWeight: number,
  returnWeight: number,
  visualDiffs: string[]
): string {
  const weightDelta = Math.abs(returnWeight - dispatchWeight);
  const weightPct = dispatchWeight > 0 ? ((weightDelta / dispatchWeight) * 100).toFixed(1) : '0';
  const reasonCode = getReasonCode(marketplace, verdict);
  const portalName =
    marketplace === 'amazon'
      ? 'Amazon India (SAFE-T)'
      : marketplace === 'flipkart'
      ? 'Flipkart Seller Protection Fund (SPF)'
      : 'Meesho Supplier Panel';

  const header = `FORMAL REIMBURSEMENT DISPUTE — ${portalName}\n`;
  const meta = `Order ID: ${orderId} | Original AWB: ${awbId}\nSKU Dispatched: ${skuName}\nReason Code: ${reasonCode}\n`;
  const weightLine = `Dispatch Weight: ${dispatchWeight}g | Sealed Return Weight: ${returnWeight}g | Variance: ${weightDelta}g (${weightPct}%)\n`;

  let description = '';
  switch (verdict) {
    case 'Suspected Swap':
      description = `The returned item does not match the SKU dispatched. Our warehouse dispatched ${skuName} (${dispatchWeight}g) with verified brand tags intact. Upon unboxing the sealed return parcel (${returnWeight}g), a completely different item was found inside. Side-by-side photographic evidence and a ${weightDelta}g (${weightPct}%) weight variance confirm a post-delivery item swap.`;
      break;
    case 'Missing Tag / Visible Wear':
      description = `The returned ${skuName} was received in used, unsaleable condition. Original brand tags verified at dispatch have been cut/removed, security seals are broken, and visible wear/staining is documented in close-up frames.`;
      break;
    case 'Weight Mismatch / Empty Box':
      description = `The sealed return parcel weighed only ${returnWeight}g compared to ${dispatchWeight}g at dispatch (${weightPct}% weight deficit). Unbroken unboxing footage confirms an empty retail box with the primary product and accessories missing.`;
      break;
    default:
      description = `Return inspection completed for ${skuName}.`;
  }

  const evidence = `\nDocumented Inspection Findings:\n${
    visualDiffs.length > 0
      ? visualDiffs.map((d, i) => `${i + 1}. ${d}`).join('\n')
      : '1. Photographic and weight discrepancy attached.'
  }\n`;

  const footer = `\nSupporting Evidence Attached: Dispatch baseline photograph, legible shipping/return AWB label, unedited unboxing keyframes, and weighing scale proof. Requesting full reimbursement per seller protection policy.`;

  return header + meta + weightLine + '\nFactual Incident Summary:\n' + description + evidence + footer;
}

function getDaysElapsed(isoDate?: string): number {
  if (!isoDate) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / (1000 * 60 * 60 * 24)));
}

function getEvidenceChecklist(
  marketplace: Marketplace,
  order?: Order,
  ret?: ReturnRecord
): { item: string; met: boolean }[] {
  const hasDispatchImg = Boolean(order?.dispatchImageBase64);
  const hasReturnImg = Boolean(ret?.returnImageBase64);
  const hasWeights = Boolean(order?.dispatchWeight && ret?.sealedReturnWeight !== undefined);
  const hasAwb = Boolean(order?.awbId && ret?.returnAwbId);
  const daysElapsed = getDaysElapsed(ret?.returnTimestamp || order?.dispatchTimestamp);

  const durationMet = ret?.videoDuration !== undefined ? ret.videoDuration <= 90 : hasReturnImg;
  const sizeMet = ret?.videoSize !== undefined ? ret.videoSize <= 250 : hasReturnImg;
  const multiAngleMet = (ret?.keyframes?.length || 0) >= 3 || hasReturnImg;

  const common = [
    { item: 'Dispatch baseline photo with verified brand tag', met: hasDispatchImg },
    { item: 'Return unboxing photo/keyframes showing received contents', met: hasReturnImg },
    { item: 'Dispatch vs. Return weighing-scale proof', met: hasWeights },
    { item: 'Legible AWB / shipping label metadata', met: hasAwb },
  ];

  if (marketplace === 'amazon') {
    const windowLeft = Math.max(0, 15 - daysElapsed);
    return [
      ...common,
      {
        item: ret?.videoDuration !== undefined
          ? `Unedited unboxing video ≤ 90s (${ret.videoDuration}s)`
          : 'Unedited unboxing video ≤ 90 seconds (1.5 min)',
        met: durationMet,
      },
      {
        item: ret?.videoSize !== undefined
          ? `Video file size ≤ 250 MB (${ret.videoSize} MB)`
          : 'Video file size ≤ 250 MB (.mp4 / .avi)',
        met: sizeMet,
      },
      {
        item: `Filed within 15-day SAFE-T window (${windowLeft} days remaining)`,
        met: daysElapsed <= 15,
      },
    ];
  }
  if (marketplace === 'flipkart') {
    const windowLeft = Math.max(0, 14 - daysElapsed);
    return [
      ...common,
      { item: 'At least 3 distinct angle photos/frames of defect/mismatch', met: multiAngleMet },
      { item: 'VMS unboxing video / keyframes ready', met: (ret?.keyframes?.length || 0) > 0 },
      { item: `Filed within 14-day SPF window (${windowLeft} days remaining)`, met: daysElapsed <= 14 },
    ];
  }
  return [
    ...common,
    { item: 'Continuous unbroken open-box video/keyframes', met: (ret?.keyframes?.length || 0) > 0 },
    { item: 'Sealed parcel label recorded before unboxing', met: hasAwb },
    { item: 'Digital scale reading captured', met: hasWeights },
  ];
}

async function imageToPngDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/png') || src.startsWith('data:image/jpeg')) return src;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 400, 400);
        ctx.drawImage(img, 0, 0, 400, 400);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function ClaimKit() {
  const searchParams = useSearchParams();
  const initialOrderParam = searchParams.get('orderId');

  const { t } = useTranslation();
  const audits = useStore((s) => s.audits);
  const orders = useStore((s) => s.orders);
  const returns = useStore((s) => s.returns);
  const hydrateFromDb = useStore((s) => s.hydrateFromDb);

  const flaggedAudits = audits.filter((a) => a.verdict !== 'Verified Match');

  const [selectedOrderId, setSelectedOrderId] = useState(
    initialOrderParam || flaggedAudits[0]?.orderId || ''
  );
  const [selectedPortal, setSelectedPortal] = useState<Marketplace>('amazon');
  const [generatedClaim, setGeneratedClaim] = useState<{
    text: string;
    reasonCode: string;
    checklist: { item: string; met: boolean }[];
  } | null>(null);
  const [portalTicketId, setPortalTicketId] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<SubmittedClaimRecord | null>(null);
  const [submittedClaims, setSubmittedClaims] = useState<SubmittedClaimRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [copied, setCopied] = useState(false);

  const loadClaimsHistory = async () => {
    try {
      const res = await fetch('/api/claims', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.claims)) {
        setSubmittedClaims(data.claims);
      }
    } catch {
      // Non-fatal UI load error
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadClaimsHistory();
  }, []);

  useEffect(() => {
    if (initialOrderParam) {
      setSelectedOrderId(initialOrderParam);
      setGeneratedClaim(null);
      setSubmittedReceipt(null);
      setSubmitError(null);
    }
  }, [initialOrderParam]);

  const selectedAudit = audits.find((a) => a.orderId === selectedOrderId);
  const selectedOrder = orders.find((o) => o.orderId === selectedOrderId);
  const selectedReturn = returns.find((r) => r.orderId === selectedOrderId);

  const daysElapsed = getDaysElapsed(selectedReturn?.returnTimestamp || selectedOrder?.dispatchTimestamp);

  const portalDeadlines = {
    amazon: {
      filing: `15-day window (${Math.max(0, 15 - daysElapsed)}d left)`,
      reply: '3 business days to respond if queried',
    },
    flipkart: {
      filing: `14-day window (${Math.max(0, 14 - daysElapsed)}d left)`,
      reply: '7-day reopen window for rejected claims',
    },
    meesho: {
      filing: `7-day window (${Math.max(0, 7 - daysElapsed)}d left)`,
      reply: 'Unbroken video mandatory for dispute review',
    },
  };

  const handleGenerate = () => {
    if (!selectedAudit || !selectedOrder) return;

    const text = generateClaimText(
      selectedOrderId,
      selectedOrder.awbId,
      selectedPortal,
      selectedOrder.skuName,
      selectedAudit.verdict,
      selectedOrder.dispatchWeight,
      selectedReturn?.sealedReturnWeight || 0,
      selectedAudit.visualDifferences
    );

    const checklist = getEvidenceChecklist(selectedPortal, selectedOrder, selectedReturn);
    const reasonCode = getReasonCode(selectedPortal, selectedAudit.verdict);

    setGeneratedClaim({ text, reasonCode, checklist });
    setSubmittedReceipt(null);
    setSubmitError(null);
  };

  const handleSubmitClaim = async () => {
    if (!generatedClaim || !selectedOrderId) return;
    setSubmittingClaim(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrderId,
          marketplace: selectedPortal,
          reasonCode: generatedClaim.reasonCode,
          portalTicketId: portalTicketId.trim() || undefined,
          claimText: generatedClaim.text,
          evidenceChecklist: generatedClaim.checklist,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit claim report');
      }

      if (data.claim) {
        setSubmittedReceipt(data.claim);
        setSubmittedClaims((prev) => [data.claim, ...prev.filter((c) => c.id !== data.claim.id)]);
      } else {
        await loadClaimsHistory();
      }
      setPortalTicketId('');
      await hydrateFromDb();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit claim report.');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleCopyAndOpenPortal = async () => {
    if (!generatedClaim) return;
    await navigator.clipboard.writeText(generatedClaim.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    window.open(PORTAL_URLS[selectedPortal], '_blank', 'noopener,noreferrer');
  };

  const handleCopy = async () => {
    if (generatedClaim) {
      await navigator.clipboard.writeText(generatedClaim.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPDF = async () => {
    if (!generatedClaim || !selectedOrder || !selectedAudit) return;

    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();

    doc.setFillColor(61, 90, 68);
    doc.rect(0, 0, 210, 26, 'F');
    doc.setFontSize(17);
    doc.setTextColor(250, 251, 242);
    doc.text('UnboxIQ (ReturnKavach) — Marketplace Evidence Kit', 15, 13);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')} | Portal: ${selectedPortal.toUpperCase()}`, 15, 20);

    doc.setTextColor(27, 36, 29);
    doc.setFontSize(12);
    doc.text(`Order ID: ${selectedOrder.orderId}`, 15, 38);
    doc.setFontSize(10);
    doc.text(`AWB: ${selectedOrder.awbId}   |   Return AWB: ${selectedReturn?.returnAwbId || 'N/A'}`, 15, 45);
    doc.text(`SKU: ${selectedOrder.skuName}   |   Value: Rs. ${selectedOrder.itemValue}`, 15, 52);
    doc.text(`AI Audit Verdict: ${selectedAudit.verdict} (${selectedAudit.confidence}% confidence)`, 15, 59);
    doc.text(`Portal Reason Code: ${generatedClaim.reasonCode}`, 15, 66);

    const dispPng = await imageToPngDataUrl(selectedOrder.dispatchImageBase64);
    const retPng = await imageToPngDataUrl(selectedReturn?.returnImageBase64 || '');

    if (dispPng && retPng) {
      doc.setFontSize(11);
      doc.text('Dispatch Baseline (Sent)', 15, 78);
      doc.text('Return Unboxing (Received)', 112, 78);
      const dispFmt = dispPng.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      const retFmt = retPng.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(dispPng, dispFmt, 15, 81, 80, 62);
      doc.addImage(retPng, retFmt, 112, 81, 80, 62);
    }

    const tableY = dispPng && retPng ? 154 : 80;
    doc.setFillColor(229, 232, 206);
    doc.rect(15, tableY, 180, 22, 'F');
    doc.setFontSize(10);
    doc.setTextColor(27, 36, 29);
    const retW = selectedReturn?.sealedReturnWeight || 0;
    const delta = Math.abs(retW - selectedOrder.dispatchWeight);
    const pct = selectedOrder.dispatchWeight > 0 ? ((delta / selectedOrder.dispatchWeight) * 100).toFixed(1) : '0';
    doc.text(`Weight Proof: Dispatch = ${selectedOrder.dispatchWeight}g   |   Return = ${retW}g   |   Variance = ${delta}g (${pct}%)`, 20, tableY + 13);

    const textY = tableY + 34;
    doc.setFontSize(11);
    doc.text('Factual Dispute Submission Text (English):', 15, textY);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(generatedClaim.text, 180);
    doc.text(lines, 15, textY + 7);

    doc.addPage();
    doc.setFontSize(13);
    doc.setTextColor(61, 90, 68);
    doc.text('Marketplace Policy & Evidence Compliance Checklist', 15, 22);
    doc.setFontSize(10);
    doc.setTextColor(27, 36, 29);
    generatedClaim.checklist.forEach((item, i) => {
      doc.text(`${item.met ? '[PASS]' : '[MISSING]'}  ${item.item}`, 18, 34 + i * 9);
    });

    doc.save(`UnboxIQ-Evidence-${selectedOrder.orderId}-${selectedPortal.toUpperCase()}.pdf`);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
          Marketplace Dispute &amp; Claim Reporting
        </span>
        <h1 className="font-display text-3xl font-semibold text-foreground mt-1">
          {t('claimTitle')}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">{t('claimDesc')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-3xl p-6 space-y-4">
          <label className="block text-sm font-semibold text-foreground">
            1. {t('selectOrder')}
          </label>
          <select
            value={selectedOrderId}
            onChange={(e) => {
              setSelectedOrderId(e.target.value);
              setGeneratedClaim(null);
            }}
            className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-secondary"
          >
            <option value="">-- {t('selectOrder')} --</option>
            {flaggedAudits.map((a) => {
              const order = orders.find((o) => o.orderId === a.orderId);
              const badge = a.sellerDecision === 'approve-claim' ? '✓ Approved' : 'Flagged';
              return (
                <option key={a.orderId} value={a.orderId}>
                  {a.orderId} — {order?.skuName} ({a.verdict}) [{badge}]
                </option>
              );
            })}
          </select>

          {selectedOrder && selectedAudit && (
            <div className="bg-card-elevated border border-border rounded-2xl p-4 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedOrder.dispatchImageBase64}
                alt={selectedOrder.skuName}
                className="w-16 h-16 rounded-xl border border-border object-cover bg-white shrink-0"
              />
              <div className="min-w-0">
                <div className="font-mono-tabular text-xs font-bold text-primary">
                  {selectedOrder.orderId} • ₹{selectedOrder.itemValue.toLocaleString('en-IN')}
                </div>
                <div className="text-sm font-semibold text-foreground truncate">
                  {selectedOrder.skuName}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Verdict: <span className="font-semibold text-danger">{selectedAudit.verdict}</span>
                </div>
              </div>
            </div>
          )}

          {flaggedAudits.length === 0 && (
            <p className="text-xs text-warning flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              No flagged disputes found yet. Inspect returns in Warehouse Scan first.
            </p>
          )}
        </div>

        <div className="bg-card border border-border rounded-3xl p-6 space-y-3">
          <label className="block text-sm font-semibold text-foreground">
            2. {t('selectPortal')}
          </label>
          <div className="space-y-2.5">
            {([
              { key: 'amazon' as Marketplace, label: t('amazonSafeT'), policy: t('amazonPolicy') },
              { key: 'flipkart' as Marketplace, label: t('flipkartSPF'), policy: t('flipkartPolicy') },
              { key: 'meesho' as Marketplace, label: t('meeshoPanel'), policy: t('meeshoPolicy') },
            ]).map((portal) => (
              <button
                key={portal.key}
                onClick={() => {
                  setSelectedPortal(portal.key);
                  setGeneratedClaim(null);
                }}
                className={`w-full text-left px-4 py-3 rounded-2xl border text-sm transition-all ${
                  selectedPortal === portal.key
                    ? 'border-primary bg-secondary/20 text-foreground shadow-xs'
                    : 'border-border bg-card-elevated text-muted-foreground hover:text-foreground hover:border-secondary'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{portal.label}</span>
                  {selectedPortal === portal.key && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                      Selected
                    </span>
                  )}
                </div>
                <div className="text-xs mt-1 text-muted-foreground">{portal.policy}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-primary" />
            <span>
              <strong>{t('filingDeadline')}:</strong> {portalDeadlines[selectedPortal].filing}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-secondary" />
            <span>
              <strong>{t('replyDeadline')}:</strong> {portalDeadlines[selectedPortal].reply}
            </span>
          </div>
        </div>

        <button
          onClick={handleGenerate}
          disabled={!selectedOrderId}
          className="px-6 py-3 bg-primary text-primary-foreground rounded-xl font-semibold text-xs sm:text-sm hover:opacity-90 disabled:opacity-40 transition-all flex items-center gap-2 shrink-0"
        >
          <FileText className="w-4 h-4" />
          {t('generateClaim')}
        </button>
      </div>

      {generatedClaim && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-card border border-border rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                <div>
                  <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" />
                    {t('claimText')}
                  </h2>
                  <p className="text-[11px] font-mono-tabular text-muted-foreground mt-0.5">
                    Editable Factual Draft • {generatedClaim.reasonCode}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card-elevated border border-border text-foreground hover:border-secondary text-xs font-semibold transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? 'Copied ✓' : t('copyText')}
                  </button>
                  <button
                    onClick={handleDownloadPDF}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 text-xs font-semibold transition-opacity"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('downloadPDF')}
                  </button>
                </div>
              </div>

              <textarea
                value={generatedClaim.text}
                onChange={(e) =>
                  setGeneratedClaim((prev) => (prev ? { ...prev, text: e.target.value } : prev))
                }
                rows={13}
                className="w-full bg-card-elevated border border-border rounded-2xl p-4 text-xs sm:text-sm text-foreground font-mono-tabular leading-relaxed focus:outline-none focus:ring-2 focus:ring-secondary resize-y"
              />
            </div>

            <div className="lg:col-span-5 bg-card border border-border rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2 pb-3 border-b border-border">
                <Shield className="w-4 h-4 text-primary" />
                {t('evidenceChecklist')}
              </h2>
              <div className="space-y-3">
                {generatedClaim.checklist.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-card-elevated border border-border text-xs"
                  >
                    {item.met ? (
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    )}
                    <span className={item.met ? 'text-foreground font-medium' : 'text-danger'}>
                      {item.item}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-3xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
                  <Send className="w-4 h-4 text-primary" />
                  Submit Claim Report
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Save &amp; log your finalized {selectedPortal.toUpperCase()} claim report for{' '}
                  <strong className="font-mono-tabular text-foreground">{selectedOrderId}</strong> into the workspace ledger.
                </p>
              </div>
              {(() => {
                const metCount = generatedClaim.checklist.filter((c) => c.met).length;
                const totalCount = generatedClaim.checklist.length;
                const allMet = metCount === totalCount;
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
                      allMet
                        ? 'bg-success-bg text-success border-success/30'
                        : 'bg-warning-bg text-warning border-warning/30'
                    }`}
                  >
                    {allMet ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {metCount}/{totalCount} Evidence Checks Met
                  </span>
                );
              })()}
            </div>

            {generatedClaim.checklist.some((c) => !c.met) && (
              <div className="p-3 rounded-xl bg-warning-bg border border-warning/30 text-warning text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Some portal checklist items are marked missing. You can still submit this claim report now, or copy &amp; attach missing media when filing on {selectedPortal.toUpperCase()}.
                </span>
              </div>
            )}

            {submitError && (
              <div className="p-3 rounded-xl bg-danger-bg border border-danger/30 text-danger text-xs">
                {submitError}
              </div>
            )}

            {submittedReceipt && (
              <div className="p-4 rounded-2xl bg-success-bg border border-success/30 text-success text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Claim Report Submitted! Reference:{' '}
                    <span className="font-mono-tabular">
                      CLM-{selectedOrderId.replace(/^ORD-/, '')}-{submittedReceipt.id}
                    </span>
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] opacity-90">
                  {new Date(submittedReceipt.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            )}

            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <input
                type="text"
                value={portalTicketId}
                onChange={(e) => setPortalTicketId(e.target.value)}
                placeholder={`Optional: ${selectedPortal.toUpperCase()} portal ticket / case ID`}
                className="flex-1 bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
              />
              <button
                type="button"
                onClick={handleCopyAndOpenPortal}
                className="px-4 py-2.5 rounded-xl bg-card-elevated border border-border hover:border-secondary text-xs font-semibold text-foreground flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Copy &amp; Open {selectedPortal.toUpperCase()} Portal
              </button>
              <button
                type="button"
                onClick={handleSubmitClaim}
                disabled={submittingClaim}
                className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-opacity shrink-0"
              >
                <Send className="w-4 h-4" />
                {submittingClaim
                  ? 'Submitting Report...'
                  : submittedReceipt
                  ? 'Resubmit Claim Report'
                  : 'Submit Claim Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="bg-card border border-border rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              Submitted Claim Reports ({submittedClaims.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Permanent audit log of claim reports saved to your database
            </p>
          </div>
        </div>

        {loadingHistory ? (
          <p className="text-xs text-muted-foreground py-4">Loading submitted claim reports...</p>
        ) : submittedClaims.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4">
            No claim reports submitted yet. Generate a Claim Kit above and click <strong>Submit Claim Report</strong>.
          </p>
        ) : (
          <div className="space-y-3">
            {submittedClaims.map((claim) => {
              const met = claim.evidenceChecklist.filter((c) => c.met).length;
              const total = claim.evidenceChecklist.length;
              return (
                <div
                  key={claim.id}
                  className="bg-card-elevated border border-border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-foreground">
                        {claim.orderId}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-secondary/25 text-primary">
                        {claim.marketplace}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-success font-semibold">
                        CLM-{claim.orderId.replace(/^ORD-/, '')}-{claim.id}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        • {met}/{total} checks
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{claim.reasonCode}</p>
                    <p className="text-[11px] font-mono-tabular text-muted-foreground">
                      Submitted: {new Date(claim.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOrderId(claim.orderId);
                        setSelectedPortal(claim.marketplace);
                        setGeneratedClaim({
                          text: claim.claimText,
                          reasonCode: claim.reasonCode,
                          checklist: claim.evidenceChecklist,
                        });
                        setSubmittedReceipt(claim);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-card border border-border hover:border-secondary text-xs font-semibold text-foreground"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(claim.claimText);
                        setCopiedId(claim.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-card border border-border hover:border-secondary text-xs font-semibold text-foreground flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedId === claim.id ? 'Copied ✓' : 'Copy'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
