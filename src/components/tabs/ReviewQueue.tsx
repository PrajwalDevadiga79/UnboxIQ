'use client';

import Link from 'next/link';
import {
  IndianRupee,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ThumbsUp,
  RotateCcw,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';

export function ReviewQueue() {
  const { t } = useTranslation();
  const audits = useStore((s) => s.audits);
  const orders = useStore((s) => s.orders);
  const returns = useStore((s) => s.returns);
  const updateAudit = useStore((s) => s.updateAudit);

  const flagged = audits.filter((a) => a.verdict !== 'Verified Match');
  const autoCleared = audits.filter((a) => a.verdict === 'Verified Match');
  const pendingReview = flagged.filter((a) => !a.sellerDecision);

  const totalRecoverable = flagged.reduce((sum, a) => {
    const order = orders.find((o) => o.orderId === a.orderId);
    return sum + (order?.itemValue || 0);
  }, 0);
  const timeSaved = audits.length * 12;

  const getVerdictColor = (verdict: string) => {
    switch (verdict) {
      case 'Suspected Swap':
      case 'Weight Mismatch / Empty Box':
        return 'bg-danger-bg text-danger border-danger/30';
      case 'Missing Tag / Visible Wear':
        return 'bg-warning-bg text-warning border-warning/30';
      case 'Verified Match':
        return 'bg-success-bg text-success border-success/30';
      default:
        return 'bg-muted text-muted-foreground border-border';
    }
  };

  const handleDecision = (orderId: string, decision: 'approve-claim' | 'genuine-restock') => {
    updateAudit(orderId, { sellerDecision: decision });
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
          Seller Review Console
        </span>
        <h1 className="font-display text-3xl font-semibold text-foreground mt-1">
          {t('reviewTitle')}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">{t('reviewDesc')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2 text-xs font-medium text-muted-foreground">
            <IndianRupee className="w-4 h-4 text-success" />
            <span>{t('totalRecoverable')}</span>
          </div>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-success">
            ₹{totalRecoverable.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2 text-xs font-medium text-muted-foreground">
            <AlertTriangle className="w-4 h-4 text-warning" />
            <span>{t('flaggedDisputes')}</span>
          </div>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-warning">
            {flagged.length}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {pendingReview.length} pending review
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2 text-xs font-medium text-muted-foreground">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span>{t('autoCleared')}</span>
          </div>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-primary">
            {autoCleared.length}
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-2 text-xs font-medium text-muted-foreground">
            <Clock className="w-4 h-4 text-secondary" />
            <span>{t('timeSaved')}</span>
          </div>
          <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-foreground">
            {timeSaved} min
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{t('minutesPerClaim')}</p>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-foreground flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-warning" />
          {t('flaggedDisputes')} ({flagged.length})
        </h2>

        {flagged.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-10 text-center text-sm text-muted-foreground">
            {t('noFlaggedReturns')}
          </div>
        ) : (
          <div className="space-y-3.5">
            {flagged.map((audit) => {
              const order = orders.find((o) => o.orderId === audit.orderId);
              const ret = returns.find((r) => r.orderId === audit.orderId);
              return (
                <div
                  key={audit.orderId}
                  className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="flex items-start gap-4 flex-1">
                    <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={order?.dispatchImageBase64}
                        alt="Dispatch"
                        className="w-14 h-14 rounded-xl border border-border object-cover bg-white"
                      />
                      <span className="text-muted-foreground text-xs">→</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ret?.returnImageBase64 || order?.dispatchImageBase64}
                        alt="Return"
                        className="w-14 h-14 rounded-xl border border-border object-cover bg-white"
                      />
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular font-bold text-foreground text-sm">
                          {audit.orderId}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${getVerdictColor(
                            audit.verdict
                          )}`}
                        >
                          {audit.verdict}
                        </span>
                        <span className="text-xs font-mono-tabular text-muted-foreground">
                          {audit.confidence}% {t('confidence')}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-muted-foreground mt-1">
                        {order?.skuName} • <span className="font-mono-tabular text-foreground font-semibold">₹{order?.itemValue.toLocaleString('en-IN')}</span>
                      </p>
                      <p className="text-sm text-foreground/90 mt-2 leading-relaxed">
                        {audit.sellerExplanation}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {audit.sellerDecision === 'approve-claim' ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-3 py-1.5 rounded-xl bg-success-bg text-success border border-success/30 font-semibold">
                          {t('statusApproved')}
                        </span>
                        <Link
                          href={`/claims?orderId=${audit.orderId}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Open Claim Kit
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    ) : audit.sellerDecision === 'genuine-restock' ? (
                      <span className="text-xs px-3 py-1.5 rounded-xl bg-secondary/20 text-primary border border-secondary/40 font-semibold">
                        {t('statusRestocked')}
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => handleDecision(audit.orderId, 'approve-claim')}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:opacity-90 text-xs font-semibold transition-all shadow-xs"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          {t('approveClaim')}
                        </button>
                        <button
                          onClick={() => handleDecision(audit.orderId, 'genuine-restock')}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card-elevated text-muted-foreground hover:text-foreground border border-border text-xs font-semibold transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t('overrideGenuine')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {autoCleared.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-foreground flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" />
            {t('autoCleared')} ({autoCleared.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {autoCleared.map((audit) => {
              const order = orders.find((o) => o.orderId === audit.orderId);
              return (
                <div
                  key={audit.orderId}
                  className="bg-card border border-success/30 rounded-2xl p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular font-bold text-foreground text-sm">
                        {audit.orderId}
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-success-bg text-success border border-success/25">
                        {t('statusAutoClear')}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {order?.skuName} • <span className="font-mono-tabular">₹{order?.itemValue.toLocaleString('en-IN')}</span>
                    </p>
                  </div>
                  <CheckCircle2 className="w-6 h-6 text-success shrink-0" />
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
