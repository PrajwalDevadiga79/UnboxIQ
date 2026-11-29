'use client';

import { LanguageProvider } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';

export function ClientProviders({ children }: { children: React.ReactNode }) {
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);

  return (
    <LanguageProvider language={language} setLanguage={setLanguage}>
      {children}
    </LanguageProvider>
  );
}
