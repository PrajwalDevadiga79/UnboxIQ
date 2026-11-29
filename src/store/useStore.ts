'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppState, Order, ReturnRecord, AuditResult, Language } from '@/types';
import { seedOrders, seedReturns, seedAudits } from './seed-data';

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      orders: seedOrders,
      returns: seedReturns,
      audits: seedAudits,
      language: 'en' as Language,
      demoMode: false,
      activeTab: 0,
      dbBackend: null,
      dbHydrated: false,

      setLanguage: (lang: Language) => set({ language: lang }),
      setDemoMode: (mode: boolean) => set({ demoMode: mode }),
      setActiveTab: (tab: number) => set({ activeTab: tab }),

      hydrateFromDb: async () => {
        try {
          const res = await fetch('/api/orders', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          set({
            orders: Array.isArray(data.orders) ? data.orders : seedOrders,
            returns: Array.isArray(data.returns) ? data.returns : seedReturns,
            audits: Array.isArray(data.audits) ? data.audits : seedAudits,
            dbBackend: data.backend || 'sqlite',
            dbHydrated: true,
          });
        } catch (err) {
          console.warn('Database hydration failed:', err);
          set({ dbHydrated: true });
        }
      },

      addOrder: (order: Order) =>
        set((state) => ({
          orders: [order, ...state.orders.filter((o) => o.orderId !== order.orderId)],
        })),

      updateOrder: (orderId: string, updates: Partial<Order>) =>
        set((state) => ({
          orders: state.orders.map((o) =>
            o.orderId === orderId ? { ...o, ...updates } : o
          ),
        })),

      addReturn: (ret: ReturnRecord) =>
        set((state) => ({
          returns: [ret, ...state.returns.filter((r) => r.orderId !== ret.orderId)],
        })),

      addAudit: (audit: AuditResult) =>
        set((state) => ({
          audits: [audit, ...state.audits.filter((a) => a.orderId !== audit.orderId)],
        })),

      updateAudit: (orderId: string, updates: Partial<AuditResult>) => {
        set((state) => ({
          audits: state.audits.map((a) =>
            a.orderId === orderId ? { ...a, ...updates } : a
          ),
        }));

        fetch(`/api/audits/${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sellerDecision: updates.sellerDecision,
            claimFiled: updates.claimFiled,
            marketplace: updates.marketplace,
          }),
        }).catch((err) => console.warn('Failed to persist audit decision:', err));
      },

      getOrder: (orderId: string) =>
        get().orders.find((o) => o.orderId === orderId),

      getReturn: (orderId: string) =>
        get().returns.find((r) => r.orderId === orderId),

      getAudit: (orderId: string) =>
        get().audits.find((a) => a.orderId === orderId),

      resetToFresh: () =>
        set({
          orders: [],
          returns: [],
          audits: [],
          demoMode: false,
        }),

      loadDemoSeed: () =>
        set({
          orders: seedOrders,
          returns: seedReturns,
          audits: seedAudits,
        }),
    }),
    {
      name: 'unboxiq-prefs-v3',
      partialize: (state) => ({
        language: state.language,
      }),
    }
  )
);
