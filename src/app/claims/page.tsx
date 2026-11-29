import { Suspense } from 'react';
import { ClaimKit } from '@/components/tabs/ClaimKit';

export default function ClaimsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading Claim Kit...</div>}>
      <ClaimKit />
    </Suspense>
  );
}
