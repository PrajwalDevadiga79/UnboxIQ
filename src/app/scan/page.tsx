import { Suspense } from 'react';
import { WarehouseScan } from '@/components/tabs/WarehouseScan';

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading Warehouse Scanner...</div>}>
      <WarehouseScan />
    </Suspense>
  );
}
