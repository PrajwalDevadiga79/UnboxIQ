'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Database, Menu } from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';
import type { Language } from '@/types';

const languages: { code: Language; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'hi', label: 'हिन्दी', short: 'हि' },
  { code: 'kn', label: 'ಕನ್ನಡ', short: 'ಕ' },
];

interface AppHeaderProps {
  onOpenSidebar: () => void;
}

export function AppHeader({ onOpenSidebar }: AppHeaderProps) {
  const pathname = usePathname();
  const { t, language, setLanguage } = useTranslation();
  const dbBackend = useStore((s) => s.dbBackend);
  const [healthDb, setHealthDb] = useState<{
    backend: string;
    connected: boolean;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        setHealthDb({
          backend: d.dbBackend || 'sqlite',
          connected: Boolean(d.dbConnected),
          error: d.dbError || null,
        });
      })
      .catch(() => {});
  }, []);

  const getSectionTitle = () => {
    if (pathname.startsWith('/scan')) return t('tab1');
    if (pathname.startsWith('/review')) return t('tab2');
    if (pathname.startsWith('/claims')) return t('tab3');
    if (pathname.startsWith('/assistant')) return t('tab4');
    return t('navHome');
  };

  return (
    <header className="sticky top-0 z-20 h-14 border-b border-border bg-card/90 backdrop-blur-md">
      <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="lg:hidden p-2 -ml-2 rounded-xl text-foreground hover:bg-background/70 border border-transparent hover:border-border transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h2 className="font-display text-base sm:text-lg font-semibold text-foreground truncate">
            {getSectionTitle()}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center bg-background/80 border border-border rounded-xl p-0.5"
            role="group"
            aria-label="Language switcher"
          >
            {languages.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`px-2 sm:px-2.5 py-1 text-xs rounded-lg transition-all font-medium ${
                  language === lang.code
                    ? 'bg-secondary text-secondary-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="hidden sm:inline">{lang.label}</span>
                <span className="sm:hidden">{lang.short}</span>
              </button>
            ))}
          </div>

          {(healthDb || dbBackend) && (
            <span
              className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-mono-tabular font-semibold border ${
                healthDb && !healthDb.connected
                  ? 'bg-danger-bg text-danger border-danger/30'
                  : 'bg-secondary/20 text-primary border-secondary/35'
              }`}
              title={
                healthDb && !healthDb.connected
                  ? healthDb.error || 'Database permission/connection error'
                  : (healthDb?.backend || dbBackend) === 'supabase'
                  ? 'Connected to Supabase PostgreSQL + Private Storage'
                  : 'Connected to Local SQLite Database'
              }
            >
              <Database className="w-3 h-3" />
              {healthDb && !healthDb.connected
                ? 'DB Grant Needed'
                : (healthDb?.backend || dbBackend) === 'supabase'
                ? 'Supabase'
                : 'SQLite DB'}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
