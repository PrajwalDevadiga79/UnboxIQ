'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ScanLine,
  ClipboardCheck,
  FileSpreadsheet,
  MessageSquareHeart,
  IndianRupee,
  AlertTriangle,
  CheckCircle2,
  Timer,
  ShieldCheck,
  PackageCheck,
  Sparkles,
  FileCheck2,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';

export default function HomePage() {
  const { t } = useTranslation();
  const orders = useStore((s) => s.orders);
  const audits = useStore((s) => s.audits);

  const flaggedAudits = audits.filter((a) => a.verdict !== 'Verified Match');
  const pendingFlagged = flaggedAudits.filter((a) => !a.sellerDecision);
  const autoCleared = audits.filter((a) => a.verdict === 'Verified Match');

  const totalRecoverable = flaggedAudits.reduce((sum, a) => {
    const order = orders.find((o) => o.orderId === a.orderId);
    return sum + (order?.itemValue || 0);
  }, 0);

  const steps = [
    {
      badge: t('step1Badge'),
      title: t('step1Title'),
      desc: t('step1Desc'),
      icon: PackageCheck,
    },
    {
      badge: t('step2Badge'),
      title: t('step2Title'),
      desc: t('step2Desc'),
      icon: Sparkles,
    },
    {
      badge: t('step3Badge'),
      title: t('step3Title'),
      desc: t('step3Desc'),
      icon: FileCheck2,
    },
  ];

  const workspaces = [
    {
      href: '/scan',
      title: t('cardScanTitle'),
      desc: t('cardScanDesc'),
      stat: `${orders.length} ${t('statTwinsLogged')}`,
      icon: ScanLine,
    },
    {
      href: '/review',
      title: t('cardReviewTitle'),
      desc: t('cardReviewDesc'),
      stat: `${pendingFlagged.length} ${t('statAwaitingReview')}`,
      icon: ClipboardCheck,
    },
    {
      href: '/claims',
      title: t('cardClaimsTitle'),
      desc: t('cardClaimsDesc'),
      stat: t('statPortals'),
      icon: FileSpreadsheet,
    },
    {
      href: '/assistant',
      title: t('cardAssistantTitle'),
      desc: t('cardAssistantDesc'),
      stat: t('statMultilingual'),
      icon: MessageSquareHeart,
    },
  ];

  return (
    <div className="space-y-9">
      <section className="bg-card border border-border rounded-3xl p-7 sm:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/20 border border-secondary/35 text-primary text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t('homeEyebrow')}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-foreground leading-[1.14]">
            {t('homeHeroTitle')}
          </h1>

          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            {t('homeHeroSubtitle')}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/scan"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity shadow-xs"
            >
              <ScanLine className="w-4 h-4" />
              <span>{t('homeCtaPrimary')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/review"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-card-elevated border border-border text-foreground text-sm font-semibold hover:border-secondary transition-colors"
            >
              <ClipboardCheck className="w-4 h-4 text-primary" />
              <span>{t('homeCtaSecondary')}</span>
              {pendingFlagged.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-danger text-white text-[10px] font-mono-tabular font-bold">
                  {pendingFlagged.length}
                </span>
              )}
              <ArrowRight className="w-4 h-4 text-muted-foreground" />
            </Link>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h2 className="font-display text-2xl font-semibold text-foreground">
            {t('howItWorksHeading')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('howItWorksSub')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.badge}
                className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-secondary/20 border border-secondary/30 text-[11px] font-mono-tabular font-semibold text-primary">
                    {step.badge}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-card-elevated border border-border text-primary flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h2 className="font-display text-2xl font-semibold text-foreground">
            {t('homeFeaturesHeading')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('homeFeaturesSub')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {workspaces.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group bg-card border border-border hover:border-secondary rounded-2xl p-5 flex flex-col justify-between transition-all hover:bg-card-elevated hover:-translate-y-0.5"
              >
                <div>
                  <div className="w-10 h-10 rounded-xl bg-secondary/20 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors mb-4">
                    <Icon className="w-5 h-5" />
                  </div>

                  <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                    {item.desc}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-border flex items-center justify-between text-xs">
                  <span className="font-mono-tabular font-medium text-muted-foreground">
                    {item.stat}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary group-hover:translate-x-0.5 transition-transform">
                    {t('homeOpenModule')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="bg-card border border-border rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-foreground">
            {t('snapshotHeading')}
          </h2>
          <span className="w-2.5 h-2.5 rounded-full bg-secondary ring-4 ring-secondary/20" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-card-elevated border border-border rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-success shrink-0" />
              <span className="truncate">{t('totalRecoverable')}</span>
            </div>
            <p className="font-mono-tabular text-2xl font-bold text-success">
              ₹{totalRecoverable.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="bg-card-elevated border border-border rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" />
              <span className="truncate">{t('flaggedReturnsLabel')}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <p className="font-mono-tabular text-2xl font-bold text-warning">
                {flaggedAudits.length}
              </p>
              <span className="text-[11px] text-muted-foreground">
                ({pendingFlagged.length} {t('pendingLabel')})
              </span>
            </div>
          </div>

          <div className="bg-card-elevated border border-border rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="truncate">{t('autoClearedGenuine')}</span>
            </div>
            <p className="font-mono-tabular text-2xl font-bold text-primary">
              {autoCleared.length}
            </p>
          </div>

          <div className="bg-card-elevated border border-border rounded-2xl p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1.5">
              <Timer className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span className="truncate">{t('claimPrepTime')}</span>
            </div>
            <p className="font-mono-tabular text-2xl font-bold text-foreground">
              &lt; 30s
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
