'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ShieldCheck,
  LayoutGrid,
  ScanLine,
  ClipboardCheck,
  FileSpreadsheet,
  MessageSquareHeart,
  IndianRupee,
  PlusCircle,
  X,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';

interface AppSidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export function AppSidebar({ mobileOpen, onClose }: AppSidebarProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const audits = useStore((s) => s.audits);
  const orders = useStore((s) => s.orders);

  const flaggedAudits = audits.filter((a) => a.verdict !== 'Verified Match');
  const pendingCount = flaggedAudits.filter((a) => !a.sellerDecision).length;
  const totalRecoverable = flaggedAudits.reduce((sum, a) => {
    const order = orders.find((o) => o.orderId === a.orderId);
    return sum + (order?.itemValue || 0);
  }, 0);

  const navItems = [
    {
      href: '/',
      label: t('navHome'),
      sub: t('sidebarNavHomeSub'),
      icon: LayoutGrid,
    },
    {
      href: '/scan',
      label: t('navScan'),
      sub: t('sidebarNavScanSub'),
      icon: ScanLine,
    },
    {
      href: '/review',
      label: t('navReview'),
      sub: t('sidebarNavReviewSub'),
      icon: ClipboardCheck,
      badge: pendingCount,
    },
    {
      href: '/claims',
      label: t('navClaims'),
      sub: t('sidebarNavClaimsSub'),
      icon: FileSpreadsheet,
    },
    {
      href: '/assistant',
      label: t('navAssistant'),
      sub: t('sidebarNavAssistantSub'),
      icon: MessageSquareHeart,
    },
  ];

  const sidebarContent = (
    <aside className="w-64 h-full flex flex-col bg-card border-r border-border">
      <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0">
        <Link href="/" onClick={onClose} className="flex items-center gap-2.5 group min-w-0">
          <div className="w-8 h-8 rounded-xl bg-secondary/25 border border-secondary/40 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="leading-none truncate">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-lg font-semibold tracking-tight text-foreground">
                {t('appName')}
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-secondary/20 text-primary">
                {t('appSubtitle')}
              </span>
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-background/60 transition-colors"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary sidebar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl transition-all group ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-foreground hover:bg-card-elevated border border-transparent hover:border-border'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-primary-foreground'
                      : 'text-primary group-hover:text-primary'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div
                    className={`text-[10px] truncate ${
                      isActive ? 'text-primary-foreground/75' : 'text-muted-foreground'
                    }`}
                  >
                    {item.sub}
                  </div>
                </div>
              </div>

              {item.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-tabular font-bold shrink-0 ${
                    isActive
                      ? 'bg-primary-foreground text-primary'
                      : item.badge > 0
                      ? 'bg-danger text-white'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-border shrink-0">
        <div className="bg-card-elevated border border-border rounded-2xl p-3.5 space-y-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <IndianRupee className="w-3.5 h-3.5 text-success" />
              <span>{t('totalRecoverable')}</span>
            </div>
            <p className="font-mono-tabular text-xl font-bold text-success mt-1">
              ₹{totalRecoverable.toLocaleString('en-IN')}
            </p>
          </div>

          <Link
            href="/scan?new=1"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{t('addCustomInput')}</span>
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-64">
        {sidebarContent}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-foreground/30 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
