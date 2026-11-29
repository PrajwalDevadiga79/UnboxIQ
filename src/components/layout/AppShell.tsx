'use client';

import { useState, useEffect } from 'react';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { AppHeader } from '@/components/header/AppHeader';
import { useStore } from '@/store/useStore';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const hydrateFromDb = useStore((s) => s.hydrateFromDb);

  useEffect(() => {
    setMounted(true);
    hydrateFromDb();
  }, [hydrateFromDb]);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-9 w-9 border-2 border-primary border-t-transparent mx-auto" />
          <p className="text-xs font-medium tracking-wide uppercase text-muted-foreground">
            Loading UnboxIQ Workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppSidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="lg:pl-64 min-h-screen flex flex-col">
        <AppHeader onOpenSidebar={() => setMobileOpen(true)} />
        <main className="flex-1">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
