'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  PackagePlus,
  Scale,
  Video,
  FileCheck,
  Camera,
  Upload,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Volume2,
  Sparkles,
  ArrowRight,
  Barcode,
  Layers,
  Clock,
  HardDrive,
  RefreshCw,
  AlertCircle,
  PlusCircle,
} from 'lucide-react';
import { useTranslation } from '@/i18n/LanguageContext';
import { useStore } from '@/store/useStore';
import type { Order, ReturnRecord, AuditResult, BarcodeLookupResponse } from '@/types';
import { processVideoFile, VideoValidationResult } from '@/lib/video-utils';
import { compressImageFile, compressDataUrl } from '@/lib/image-utils';
import { speakText } from '@/lib/speech';

export function WarehouseScan() {
  const searchParams = useSearchParams();
  const initialOrderParam = searchParams.get('orderId');
  const isNewParam = searchParams.get('new') === '1';

  const { t, language } = useTranslation();
  const orders = useStore((s) => s.orders);
  const returns = useStore((s) => s.returns);
  const audits = useStore((s) => s.audits);
  const demoMode = useStore((s) => s.demoMode);
  const addOrder = useStore((s) => s.addOrder);
  const addReturn = useStore((s) => s.addReturn);
  const addAudit = useStore((s) => s.addAudit);

  const [workspaceMode, setWorkspaceMode] = useState<'both' | 'dispatch' | 'return'>('both');

  const [dispOrderId, setDispOrderId] = useState('ORD-415');
  const [dispAwbId, setDispAwbId] = useState('AWB-IN-88991200');
  const [dispSkuName, setDispSkuName] = useState('Printed Silk Bandhani Dupatta');
  const [dispCategory, setDispCategory] = useState('Clothing');
  const [dispItemValue, setDispItemValue] = useState(899);
  const [dispWeight, setDispWeight] = useState(210);
  const [dispTagIntact, setDispTagIntact] = useState(true);
  const [dispReturnPolicy, setDispReturnPolicy] = useState(
    'Return within 15 days. Original brand tag & seal must remain intact and product must be unworn.'
  );
  const [dispImage, setDispImage] = useState<string>('');
  const [dispSaved, setDispSaved] = useState(false);
  const [dispError, setDispError] = useState<string | null>(null);

  const [selectedReturnOrderId, setSelectedReturnOrderId] = useState<string>(
    initialOrderParam || orders[0]?.orderId || ''
  );
  const [returnAwbId, setReturnAwbId] = useState('');
  const [returnWeight, setReturnWeight] = useState<number>(0);
  const [returnImage, setReturnImage] = useState<string>('');
  const [keyframes, setKeyframes] = useState<string[]>([]);
  const [videoValidation, setVideoValidation] = useState<VideoValidationResult | null>(null);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  const [webcamTarget, setWebcamTarget] = useState<'dispatch' | 'return'>('dispatch');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isBarcodeOpen, setIsBarcodeOpen] = useState(false);
  const [barcodeTarget, setBarcodeTarget] = useState<'dispatch' | 'return'>('dispatch');
  const [manualBarcode, setManualBarcode] = useState('');
  const [barcodeCamError, setBarcodeCamError] = useState<string | null>(null);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [scannedProduct, setScannedProduct] = useState<BarcodeLookupResponse | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const qrInstanceRef = useRef<any>(null);
  const barcodeHandledRef = useRef(false);

  const [isCustomEntryMode, setIsCustomEntryMode] = useState(isNewParam);

  const generateNextOrderId = () => {
    let num = 501;
    while (orders.some((o) => o.orderId === `ORD-${num}`)) {
      num += 1;
    }
    return `ORD-${num}`;
  };

  const handleStartCustomOrder = () => {
    const nextId = generateNextOrderId();
    setIsCustomEntryMode(true);
    setDispOrderId(nextId);
    setDispAwbId(`AWB-IN-${Math.floor(10000000 + Math.random() * 89999999)}`);
    setDispSkuName('');
    setDispCategory('Clothing');
    setDispItemValue(0);
    setDispWeight(0);
    setDispTagIntact(true);
    setDispReturnPolicy('Return within 15 days. Original brand tag & seal must remain intact and product must be unworn.');
    setDispImage('');
    setDispError(null);
    setDispSaved(false);

    setSelectedReturnOrderId('');
    setReturnAwbId(`RET-${nextId}`);
    setReturnWeight(0);
    setReturnImage('');
    setKeyframes([]);
    setVideoValidation(null);
    setAuditError(null);
  };

  useEffect(() => {
    if (isNewParam) {
      handleStartCustomOrder();
      return;
    }
    const targetId =
      initialOrderParam && orders.some((o) => o.orderId === initialOrderParam)
        ? initialOrderParam
        : selectedReturnOrderId || orders[0]?.orderId || '';
    if (targetId) {
      handleSelectOrder(targetId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderParam, isNewParam]);

  const lookupAndApplyBarcode = async (
    rawCode: string,
    snapshotBase64?: string,
    autoClose = false
  ) => {
    const code = rawCode.trim();
    if (!code && !snapshotBase64) return;

    setIsLookingUpBarcode(true);
    setBarcodeCamError(null);

    try {
      if (code) {
        const storeMatch = orders.find(
          (o) =>
            o.awbId.toLowerCase() === code.toLowerCase() ||
            o.orderId.toLowerCase() === code.toLowerCase()
        );
        if (storeMatch) {
          const result: BarcodeLookupResponse = {
            found: true,
            source: 'store',
            barcode: code,
            skuName: storeMatch.skuName,
            category: storeMatch.skuCategory,
            estimatedWeightGrams: storeMatch.dispatchWeight,
            estimatedPriceINR: storeMatch.itemValue,
            description: `Matched existing order ${storeMatch.orderId}`,
            imageBase64: storeMatch.dispatchImageBase64,
          };
          setScannedProduct(result);
          if (barcodeTarget === 'return') {
            handleSelectOrder(storeMatch.orderId);
            setReturnAwbId(storeMatch.awbId);
          } else {
            setDispAwbId(storeMatch.awbId);
            setDispSkuName(storeMatch.skuName);
            setDispCategory(storeMatch.skuCategory);
            setDispWeight(storeMatch.dispatchWeight);
            setDispItemValue(storeMatch.itemValue);
          }
          if (autoClose) setIsBarcodeOpen(false);
          return;
        }
      }

      const res = await fetch('/api/barcode-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcode: code, imageBase64: snapshotBase64 }),
      });
      const data: BarcodeLookupResponse = await res.json();
      if (!res.ok) {
        throw new Error((data as unknown as { error?: string }).error || 'Lookup failed');
      }

      const finalCode = data.barcode || code;
      setScannedProduct(data);
      if (finalCode) setManualBarcode(finalCode);

      if (barcodeTarget === 'dispatch') {
        if (finalCode) setDispAwbId(finalCode);
        if (data.skuName) setDispSkuName(data.skuName);
        if (data.category) setDispCategory(data.category);
        if (data.estimatedWeightGrams) setDispWeight(data.estimatedWeightGrams);
        if (data.estimatedPriceINR) setDispItemValue(data.estimatedPriceINR);
        if (data.imageBase64 && !dispImage) setDispImage(data.imageBase64);
      } else if (finalCode) {
        setReturnAwbId(finalCode);
      }

      if (autoClose && (data.found || finalCode)) {
        setIsBarcodeOpen(false);
      }
    } catch (err) {
      setBarcodeCamError(
        err instanceof Error ? err.message : 'Barcode lookup failed. You can enter details manually.'
      );
    } finally {
      setIsLookingUpBarcode(false);
    }
  };

  const handleSnapBarcodeFrame = async () => {
    const videoEl = document.querySelector('#qr-reader video') as HTMLVideoElement | null;
    if (!videoEl || !videoEl.videoWidth) {
      setBarcodeCamError('Camera preview is not active yet. Upload a barcode photo or enter digits below.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const snapshotDataUrl = canvas.toDataURL('image/jpeg', 0.9);

    let decoded = '';
    if (qrInstanceRef.current) {
      try {
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
        if (blob) {
          const file = new File([blob], 'barcode-snap.jpg', { type: 'image/jpeg' });
          const scanRes = await qrInstanceRef.current.scanFileV2(file, false);
          decoded = scanRes?.decodedText || '';
        }
      } catch {
        // Local decoder couldn't read blurry frame; Gemini Vision in lookupAndApplyBarcode will decode it
      }
    }

    await lookupAndApplyBarcode(decoded, snapshotDataUrl, false);
  };

  const handleUploadBarcodePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBarcodeCamError(null);
    setIsLookingUpBarcode(true);

    let decoded = '';
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      const fileScanner = qrInstanceRef.current || new Html5Qrcode('qr-reader', {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.CODE_93,
          Html5QrcodeSupportedFormats.ITF,
          Html5QrcodeSupportedFormats.CODABAR,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.DATA_MATRIX,
          Html5QrcodeSupportedFormats.PDF_417,
        ],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      const res = await fileScanner.scanFileV2(file, false);
      decoded = res?.decodedText || '';
    } catch {
      // Fallback to Gemini Vision below
    }

    const compressed = await compressImageFile(file, 1024, 0.88).catch(() => undefined);
    await lookupAndApplyBarcode(decoded, compressed, false);
  };

  useEffect(() => {
    if (!isBarcodeOpen) return;
    let cancelled = false;
    let started = false;
    barcodeHandledRef.current = false;

    const startScanner = async () => {
      setBarcodeCamError(null);
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
        if (cancelled) return;

        const qrInstance = new Html5Qrcode('qr-reader', {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.CODE_93,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.CODABAR,
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.DATA_MATRIX,
            Html5QrcodeSupportedFormats.PDF_417,
          ],
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
        });
        qrInstanceRef.current = qrInstance;

        let cameraConfig: string | MediaTrackConstraints = { facingMode: 'user' };
        try {
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0) {
            const backCam = cameras.find((c) => /back|rear|environment/i.test(c.label));
            cameraConfig = backCam ? backCam.id : cameras[0].id;
          }
        } catch {
          cameraConfig = { facingMode: 'environment' };
        }

        if (cancelled) return;

        await qrInstance.start(
          cameraConfig,
          {
            fps: 15,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
              width: Math.max(200, Math.floor(viewfinderWidth * 0.82)),
              height: Math.max(110, Math.floor(viewfinderHeight * 0.5)),
            }),
            videoConstraints: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          (decodedText: string) => {
            if (barcodeHandledRef.current) return;
            barcodeHandledRef.current = true;
            setManualBarcode(decodedText);
            lookupAndApplyBarcode(decodedText, undefined, false);
          },
          () => {}
        );
        started = true;
      } catch (err) {
        if (!cancelled) {
          setBarcodeCamError(
            err instanceof Error
              ? `Camera unavailable (${err.message}). Upload a barcode photo or enter barcode below.`
              : 'Camera scanner unavailable. Upload a barcode photo or enter barcode below.'
          );
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      const inst = qrInstanceRef.current;
      qrInstanceRef.current = null;
      if (inst && started) {
        inst
          .stop()
          .then(() => inst.clear())
          .catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBarcodeOpen, barcodeTarget]);

  const activeOrder = orders.find((o) => o.orderId === selectedReturnOrderId);
  const activeReturn = returns.find((r) => r.orderId === selectedReturnOrderId);
  const currentAudit = audits.find((a) => a.orderId === selectedReturnOrderId);

  const handleSelectOrder = (orderId: string) => {
    setIsCustomEntryMode(false);
    setSelectedReturnOrderId(orderId);
    setAuditError(null);
    const matchedReturn = returns.find((r) => r.orderId === orderId);
    if (matchedReturn) {
      setReturnAwbId(matchedReturn.returnAwbId);
      setReturnWeight(matchedReturn.sealedReturnWeight);
      setReturnImage(matchedReturn.returnImageBase64);
      setKeyframes(matchedReturn.keyframes || []);
    } else {
      const order = orders.find((o) => o.orderId === orderId);
      setReturnAwbId(`RET-${orderId}`);
      setReturnWeight(order ? order.dispatchWeight : 0);
      setReturnImage('');
      setKeyframes([]);
    }
    setVideoValidation(null);
  };

  const handleDispatchImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDispError(null);
    try {
      const compressed = await compressImageFile(file);
      setDispImage(compressed);
    } catch {
      setDispError('Could not process the selected dispatch image.');
    }
  };

  const handleReturnMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAuditError(null);

    if (file.type.startsWith('video/')) {
      setIsProcessingVideo(true);
      try {
        const result = await processVideoFile(file);
        setVideoValidation(result);
        if (result.keyframes.length > 0) {
          setKeyframes(result.keyframes);
          setReturnImage(result.keyframes[2] || result.keyframes[0]);
        } else if (result.error) {
          setAuditError(result.error);
        }
      } catch (err) {
        console.error('Video processing error:', err);
        setAuditError('Failed to extract keyframes from video.');
      } finally {
        setIsProcessingVideo(false);
      }
    } else if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageFile(file);
        setReturnImage(compressed);
        setKeyframes([compressed]);
        setVideoValidation(null);
      } catch {
        setAuditError('Could not process the selected return photo.');
      }
    }
  };

  const startWebcam = async (target: 'dispatch' | 'return') => {
    setWebcamTarget(target);
    setIsWebcamOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch {
      alert('Camera access denied or unavailable. Please use file upload.');
      setIsWebcamOpen(false);
    }
  };

  const captureWebcamSnapshot = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const rawDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const compressed = await compressDataUrl(rawDataUrl).catch(() => rawDataUrl);
      if (webcamTarget === 'dispatch') {
        setDispImage(compressed);
        setDispError(null);
      } else {
        setReturnImage(compressed);
        setKeyframes([compressed]);
        setAuditError(null);
      }
    }
    stopWebcam();
  };

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsWebcamOpen(false);
  };

  const handleSaveDispatch = async () => {
    setDispError(null);
    if (!dispOrderId.trim() || !dispSkuName.trim()) {
      setDispError('Order ID and SKU Name are required.');
      return;
    }
    if (!dispWeight || dispWeight <= 0) {
      setDispError('Please enter a valid positive dispatch weight in grams.');
      return;
    }
    if (!dispImage) {
      setDispError('Please upload or capture a real Dispatch Photo before saving the digital twin.');
      return;
    }

    const cleanId = dispOrderId.trim();
    const newOrder: Order = {
      orderId: cleanId,
      awbId: dispAwbId.trim() || `AWB-${cleanId}`,
      skuName: dispSkuName.trim(),
      skuCategory: dispCategory,
      itemValue: Number(dispItemValue) || 0,
      dispatchWeight: Number(dispWeight),
      tagSealIntact: dispTagIntact,
      dispatchImageBase64: dispImage,
      dispatchTimestamp: new Date().toISOString(),
      returnPolicy: dispReturnPolicy.trim() || 'Return within 15 days with original brand tags intact.',
      status: 'dispatched',
    };

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newOrder),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save order to database');
      }

      const savedOrder: Order = data.order || newOrder;
      addOrder(savedOrder);
      setIsCustomEntryMode(false);
      setSelectedReturnOrderId(cleanId);
      setReturnAwbId(`RET-${cleanId}`);
      setReturnWeight(Number(dispWeight));
      setReturnImage('');
      setKeyframes([]);
      setVideoValidation(null);
      setAuditError(null);
      setDispSaved(true);
      setTimeout(() => setDispSaved(false), 3000);
    } catch (err) {
      setDispError(err instanceof Error ? err.message : 'Failed to save order to database.');
    }
  };

  const handleRunAudit = async () => {
    setAuditError(null);
    if (!activeOrder) {
      setAuditError('Please save or select a dispatched order first.');
      return;
    }

    const rawReturnImg = returnImage || activeReturn?.returnImageBase64 || '';
    if (!rawReturnImg) {
      setAuditError('Please upload a real return photo/video or take a webcam snapshot before running AI audit.');
      return;
    }

    setIsAuditing(true);

    try {
      let dispatchImg = activeOrder.dispatchImageBase64;
      let retImg = rawReturnImg;
      if (!demoMode) {
        if (dispatchImg.startsWith('data:image/svg')) {
          dispatchImg = await compressDataUrl(dispatchImg, 800, 0.85);
        }
        if (retImg.startsWith('data:image/svg')) {
          retImg = await compressDataUrl(retImg, 800, 0.85);
        }
      }

      const rasterKeyframes = await Promise.all(
        (keyframes.length > 0 ? keyframes : [retImg]).slice(0, 4).map(async (kf) => {
          if (!demoMode && kf.startsWith('data:image/svg')) {
            return compressDataUrl(kf, 800, 0.85);
          }
          return kf;
        })
      );

      const returnRecord: ReturnRecord = {
        returnAwbId: returnAwbId.trim() || `RET-${selectedReturnOrderId}`,
        orderId: selectedReturnOrderId,
        sealedReturnWeight: Number(returnWeight),
        returnImageBase64: retImg,
        keyframes: rasterKeyframes,
        videoDuration: videoValidation?.durationSeconds,
        videoSize: videoValidation?.sizeMB,
        returnTimestamp: new Date().toISOString(),
      };
      addReturn(returnRecord);

      const res = await fetch('/api/audit-return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedReturnOrderId,
          returnAwbId: returnRecord.returnAwbId,
          dispatchImageBase64: dispatchImg,
          returnImageBase64: retImg,
          keyframes: rasterKeyframes,
          skuName: activeOrder.skuName,
          skuCategory: activeOrder.skuCategory,
          dispatchWeight: activeOrder.dispatchWeight,
          returnWeight: Number(returnWeight),
          tagSealIntact: activeOrder.tagSealIntact,
          lang: language,
          demoMode,
          videoDuration: videoValidation?.durationSeconds,
          videoSize: videoValidation?.sizeMB,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Audit API request failed');
      }

      if (data._savedReturn) {
        addReturn(data._savedReturn as ReturnRecord);
        setReturnImage(data._savedReturn.returnImageBase64);
        setKeyframes(data._savedReturn.keyframes || []);
        delete data._savedReturn;
      }

      addAudit(data as AuditResult);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Audit request failed';
      console.error('Audit failed:', err);
      setAuditError(msg);
    } finally {
      setIsAuditing(false);
    }
  };

  const dispatchW = activeOrder?.dispatchWeight || 0;
  const returnW = Number(returnWeight) || 0;
  const weightDeltaGrams = returnW - dispatchW;
  const weightDeltaPercent = dispatchW > 0 ? ((Math.abs(weightDeltaGrams) / dispatchW) * 100).toFixed(1) : '0';
  const isWeightAnomaly = dispatchW > 0 && Math.abs(weightDeltaGrams) / dispatchW > 0.08;

  const getVerdictStyle = (verdict?: string) => {
    switch (verdict) {
      case 'Verified Match':
        return { bg: 'bg-success-bg border-success/30 text-success', icon: CheckCircle2 };
      case 'Suspected Swap':
      case 'Weight Mismatch / Empty Box':
        return { bg: 'bg-danger-bg border-danger/30 text-danger', icon: XCircle };
      case 'Missing Tag / Visible Wear':
        return { bg: 'bg-warning-bg border-warning/30 text-warning', icon: AlertTriangle };
      default:
        return { bg: 'bg-muted border-border text-muted-foreground', icon: HelpCircle };
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Warehouse Inspection
          </span>
          <h1 className="font-display text-3xl font-semibold text-foreground mt-1">
            {t('tab1')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Log your own Dispatch Digital Twin, upload return photos or unboxing video, and run live multimodal inspection.
          </p>
        </div>

        <div className="flex items-center bg-card border border-border rounded-xl p-1 self-start">
          {([
            { id: 'both', label: 'Split Workbench' },
            { id: 'dispatch', label: 'Dispatch Only' },
            { id: 'return', label: 'Return Intake Only' },
          ] as const).map((view) => (
            <button
              key={view.id}
              onClick={() => setWorkspaceMode(view.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                workspaceMode === view.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {view.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-secondary/25 text-primary">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-foreground">
              {isCustomEntryMode ? 'Adding Your Own Custom Order' : 'Active Inspection Case'}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Keep existing demo orders intact or add your own custom order &amp; live audit
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleStartCustomOrder}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              isCustomEntryMode
                ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                : 'bg-secondary/25 text-primary border-secondary/50 hover:bg-primary hover:text-primary-foreground'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Custom Input
          </button>

          {orders.map((o) => (
            <button
              key={o.orderId}
              onClick={() => handleSelectOrder(o.orderId)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono-tabular font-semibold border transition-all ${
                !isCustomEntryMode && selectedReturnOrderId === o.orderId
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card-elevated border-border text-foreground hover:border-secondary'
              }`}
            >
              {o.orderId} · {o.skuCategory}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-6 ${workspaceMode === 'both' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 max-w-3xl mx-auto'}`}>
        {(workspaceMode === 'both' || workspaceMode === 'dispatch') && (
          <section className="bg-card border border-border rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-secondary/20 text-primary rounded-xl">
                  <PackagePlus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-foreground">
                    {t('dispatchTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">{t('dispatchDesc')}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setBarcodeTarget('dispatch');
                  setScannedProduct(null);
                  setManualBarcode('');
                  setIsBarcodeOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-card-elevated text-foreground hover:border-secondary text-xs font-semibold rounded-xl border border-border transition-colors"
              >
                <Barcode className="w-4 h-4 text-primary" />
                {t('scanBarcode')}
              </button>
            </div>

            {dispError && (
              <div className="p-3 rounded-xl bg-danger-bg border border-danger/30 text-danger text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{dispError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('orderId')}
                </label>
                <input
                  type="text"
                  value={dispOrderId}
                  onChange={(e) => setDispOrderId(e.target.value)}
                  className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('awbId')}
                </label>
                <input
                  type="text"
                  value={dispAwbId}
                  onChange={(e) => setDispAwbId(e.target.value)}
                  className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('skuName')}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Navy Embroidered Kurta (M)"
                  value={dispSkuName}
                  onChange={(e) => setDispSkuName(e.target.value)}
                  className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-secondary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('skuCategory')}
                </label>
                <select
                  value={dispCategory}
                  onChange={(e) => setDispCategory(e.target.value)}
                  className="w-full bg-card-elevated border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                >
                  <option value="Clothing">Clothing</option>
                  <option value="Electronics">Electronics</option>
                  <option value="Footwear">Footwear</option>
                  <option value="Jewelry">Jewelry</option>
                  <option value="Beauty">Beauty</option>
                  <option value="Grocery">Grocery</option>
                  <option value="Home">Home</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('itemValue')}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-sm font-mono-tabular text-muted-foreground">₹</span>
                  <input
                    type="number"
                    placeholder="e.g. 1299"
                    value={dispItemValue || ''}
                    onChange={(e) => setDispItemValue(Number(e.target.value))}
                    className="w-full bg-card-elevated border border-border rounded-xl pl-8 pr-3.5 py-2.5 text-sm font-mono-tabular text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-secondary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('dispatchWeight')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    placeholder="e.g. 410"
                    value={dispWeight || ''}
                    onChange={(e) => setDispWeight(Number(e.target.value))}
                    className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-secondary"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs text-muted-foreground">grams</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                Store SKU Return Policy (Grounds Shopper Assistant)
              </label>
              <input
                type="text"
                value={dispReturnPolicy}
                onChange={(e) => setDispReturnPolicy(e.target.value)}
                className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
              />
            </div>

            <label className="flex items-center gap-3 p-3 rounded-xl bg-card-elevated border border-border cursor-pointer hover:border-secondary transition-colors">
              <input
                type="checkbox"
                checked={dispTagIntact}
                onChange={(e) => setDispTagIntact(e.target.checked)}
                className="w-4 h-4 rounded accent-primary"
              />
              <span className="text-xs font-medium text-foreground">
                {t('tagSealStatus')} (Verified at packing table)
              </span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-2">
                {t('dispatchPhoto')} <span className="text-danger">*</span>
              </label>
              <div className="flex gap-2.5">
                <label className="flex-1 flex items-center justify-center gap-2 p-3 border border-dashed border-secondary rounded-xl cursor-pointer hover:bg-secondary/10 bg-card-elevated transition-all text-xs font-semibold text-foreground">
                  <Upload className="w-4 h-4 text-primary" />
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleDispatchImageUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => startWebcam('dispatch')}
                  className="flex items-center gap-2 px-4 py-2.5 bg-card-elevated hover:border-secondary text-foreground border border-border rounded-xl text-xs font-semibold transition-colors"
                >
                  <Camera className="w-4 h-4 text-primary" />
                  Webcam
                </button>
              </div>

              {dispImage && (
                <div className="mt-3 relative rounded-xl overflow-hidden border border-border bg-white h-36 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dispImage} alt="Dispatch Twin" className="max-h-full object-contain" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-primary text-primary-foreground text-[10px] font-semibold">
                    Baseline Ready ✓
                  </span>
                </div>
              )}
            </div>

            <button
              onClick={handleSaveDispatch}
              className={`w-full py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                dispSaved
                  ? 'bg-success text-white'
                  : 'bg-primary text-primary-foreground hover:opacity-90'
              }`}
            >
              {dispSaved ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Dispatch Twin Saved!
                </>
              ) : (
                <>
                  <FileCheck className="w-4 h-4" />
                  {t('saveDispatch')}
                </>
              )}
            </button>
          </section>
        )}

        {(workspaceMode === 'both' || workspaceMode === 'return') && (
          <section className="bg-card border border-border rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-warning-bg text-warning rounded-xl">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold text-foreground">
                    {t('returnTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">{t('returnDesc')}</p>
                </div>
              </div>
              {activeOrder && (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-secondary/20 text-primary border border-secondary/40 font-mono-tabular font-bold">
                  {activeOrder.orderId}
                </span>
              )}
            </div>

            {auditError && (
              <div className="p-3 rounded-xl bg-danger-bg border border-danger/30 text-danger text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{auditError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                Dispatched Order
              </label>
              <select
                value={selectedReturnOrderId}
                onChange={(e) => handleSelectOrder(e.target.value)}
                className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
              >
                <option value="">-- Select or save a Dispatch Order --</option>
                {orders.map((o) => (
                  <option key={o.orderId} value={o.orderId}>
                    {o.orderId} — {o.skuName} ({o.dispatchWeight}g • ₹{o.itemValue})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    {t('returnAwbId')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setBarcodeTarget('return');
                      setScannedProduct(null);
                      setManualBarcode('');
                      setIsBarcodeOpen(true);
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
                  >
                    <Barcode className="w-3 h-3" /> Scan
                  </button>
                </div>
                <input
                  type="text"
                  value={returnAwbId}
                  onChange={(e) => setReturnAwbId(e.target.value)}
                  className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  {t('sealedReturnWeight')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={returnWeight}
                    onChange={(e) => setReturnWeight(Number(e.target.value))}
                    className="w-full bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                  />
                  <span className="absolute right-3.5 top-2.5 text-xs text-muted-foreground">grams</span>
                </div>
              </div>
            </div>

            {activeOrder && (
              <div
                className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                  isWeightAnomaly
                    ? 'bg-danger-bg border-danger/30 text-danger'
                    : 'bg-success-bg border-success/30 text-success'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {isWeightAnomaly ? (
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                  )}
                  <div>
                    <span className="text-xs font-bold font-mono-tabular uppercase block">
                      {t('weightDelta')}: {weightDeltaGrams > 0 ? `+${weightDeltaGrams}` : weightDeltaGrams}g ({weightDeltaPercent}%)
                    </span>
                    <p className="text-xs opacity-90">
                      {isWeightAnomaly
                        ? `${t('weightMismatch')} (>8% threshold)`
                        : t('weightMatch')}
                    </p>
                  </div>
                </div>
                <div className="text-right text-[11px] font-mono-tabular font-semibold">
                  <div>Disp: {dispatchW}g</div>
                  <div>Ret: {returnW}g</div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">
                  {t('unboxingUpload')} <span className="text-danger">*</span>
                </label>
                <span className="text-[11px] text-primary font-medium flex items-center gap-1">
                  <Video className="w-3.5 h-3.5" />
                  SAFE-T ≤90s / ≤250MB
                </span>
              </div>

              <div className="flex gap-2.5">
                <label className="flex-1 flex items-center justify-center gap-2 p-3 border border-dashed border-secondary rounded-xl cursor-pointer hover:bg-secondary/10 bg-card-elevated transition-all text-xs font-semibold text-foreground">
                  <Video className="w-4 h-4 text-primary" />
                  {isProcessingVideo ? 'Extracting 4 Keyframes...' : 'Upload Video / Photo'}
                  <input
                    type="file"
                    accept="video/*,image/*"
                    onChange={handleReturnMediaUpload}
                    className="hidden"
                    disabled={isProcessingVideo}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => startWebcam('return')}
                  className="flex items-center gap-2 px-4 py-2.5 bg-card-elevated hover:border-secondary text-foreground border border-border rounded-xl text-xs font-semibold transition-colors"
                >
                  <Camera className="w-4 h-4 text-primary" />
                  Webcam
                </button>
              </div>

              {returnImage && keyframes.length <= 1 && (
                <div className="relative rounded-xl overflow-hidden border border-border bg-white h-32 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={returnImage} alt="Return Item" className="max-h-full object-contain" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-primary text-primary-foreground text-[10px] font-semibold">
                    Return Photo Ready ✓
                  </span>
                </div>
              )}

              {videoValidation && (
                <div className="p-3 bg-card-elevated border border-border rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-primary" />
                      {t('videoCompliance')}:
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        videoValidation.valid
                          ? 'bg-success-bg text-success'
                          : 'bg-danger-bg text-danger'
                      }`}
                    >
                      {videoValidation.valid ? 'SAFE-T Compliant' : 'Non-Compliant'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 font-mono-tabular">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{videoValidation.durationSeconds}s / 90s</span>
                      {videoValidation.durationValid ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-danger" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-tabular">
                      <HardDrive className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>{videoValidation.sizeMB} MB</span>
                      {videoValidation.sizeValid ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-danger" />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {keyframes.length > 1 && (
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground mb-1.5 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    Extracted Keyframes
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {keyframes.map((kf, idx) => {
                      const labels = ['Label/AWB', 'Scale/Box', 'Item', 'Tag/Wear'];
                      return (
                        <div
                          key={idx}
                          className="relative rounded-xl overflow-hidden border border-border bg-white aspect-square flex flex-col justify-end"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={kf}
                            alt={`Keyframe ${idx + 1}`}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          <div className="relative z-10 bg-foreground/80 px-1 py-0.5 text-[9px] text-white text-center font-medium truncate">
                            {idx + 1}. {labels[idx] || 'Frame'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleRunAudit}
              disabled={isAuditing || !activeOrder}
              className="w-full py-3.5 rounded-xl bg-primary hover:opacity-90 text-primary-foreground font-semibold text-sm shadow-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              {isAuditing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  {demoMode ? 'Running Demo Audit...' : 'Analyzing with Gemini Vision...'}
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {t('runAudit')}
                </>
              )}
            </button>
          </section>
        )}
      </div>

      {currentAudit && (
        <section className="bg-card border border-border rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-border">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono-tabular font-semibold text-primary">
                <span>ORDER {currentAudit.orderId}</span>
                <span>•</span>
                <span className="text-muted-foreground font-sans">{activeOrder?.skuName}</span>
              </div>
              <h2 className="font-display text-2xl font-semibold text-foreground mt-1">
                {currentAudit.verdict}
              </h2>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div
                className={`px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 ${
                  getVerdictStyle(currentAudit.verdict).bg
                }`}
              >
                {(() => {
                  const Icon = getVerdictStyle(currentAudit.verdict).icon;
                  return <Icon className="w-4 h-4" />;
                })()}
                {currentAudit.verdict}
              </div>

              <button
                onClick={() => speakText(currentAudit.sellerExplanation, language)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-secondary/20 text-primary hover:bg-secondary/30 border border-secondary/40 text-xs font-semibold transition-colors"
              >
                <Volume2 className="w-4 h-4" />
                <span>{t('listenSummary')}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-foreground font-mono-tabular">
                Confidence Score: {currentAudit.confidence}%
              </span>
              <span className="text-muted-foreground">
                Evaluated across 4 independent signals
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-700"
                style={{ width: `${currentAudit.confidence}%` }}
              />
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Side-by-Side Visual Baseline vs. Return
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-card-elevated rounded-2xl p-4 border border-border">
                <span className="text-xs font-semibold text-foreground block mb-2.5">
                  Dispatch Digital Twin (Baseline)
                </span>
                <div className="h-52 rounded-xl overflow-hidden bg-white border border-border flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeOrder?.dispatchImageBase64}
                    alt="Dispatch"
                    className="max-h-full object-contain"
                  />
                </div>
                <div className="mt-2.5 text-xs font-mono-tabular text-muted-foreground flex justify-between">
                  <span>Weight: {activeOrder?.dispatchWeight}g</span>
                  <span>Tag: {activeOrder?.tagSealIntact ? 'Intact ✓' : 'N/A'}</span>
                </div>
              </div>

              <div className="bg-card-elevated rounded-2xl p-4 border border-border">
                <span className="text-xs font-semibold text-foreground block mb-2.5">
                  Return Unboxing Intake
                </span>
                <div className="h-52 rounded-xl overflow-hidden bg-white border border-border flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={returnImage || activeReturn?.returnImageBase64}
                    alt="Return"
                    className="max-h-full object-contain"
                  />
                </div>
                <div className="mt-2.5 text-xs font-mono-tabular text-muted-foreground flex justify-between">
                  <span>Weight: {returnWeight || activeReturn?.sealedReturnWeight}g</span>
                  <span className={isWeightAnomaly ? 'text-danger font-bold' : 'text-success font-semibold'}>
                    Delta: {weightDeltaGrams}g ({weightDeltaPercent}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {currentAudit.signals.map((sig, i) => (
              <div
                key={i}
                className={`p-4 rounded-2xl border text-xs ${
                  sig.status === 'pass'
                    ? 'bg-success-bg/60 border-success/25'
                    : sig.status === 'fail'
                    ? 'bg-danger-bg/60 border-danger/25'
                    : 'bg-warning-bg/60 border-warning/25'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-foreground">{sig.signalName}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      sig.status === 'pass'
                        ? 'bg-success text-white'
                        : sig.status === 'fail'
                        ? 'bg-danger text-white'
                        : 'bg-warning text-white'
                    }`}
                  >
                    {sig.status}
                  </span>
                </div>
                <p className="text-foreground/85 leading-relaxed">{sig.details}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {currentAudit.visualDifferences.length > 0 && (
              <div className="bg-card-elevated border border-border rounded-2xl p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  {t('visualDiffs')}
                </h4>
                <ul className="space-y-1.5 text-xs text-foreground">
                  {currentAudit.visualDifferences.map((d, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-danger font-bold">•</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-secondary/15 border border-secondary/40 rounded-2xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    {t('sellerExplanation')} ({language.toUpperCase()})
                  </h4>
                  <button
                    onClick={() => speakText(currentAudit.sellerExplanation, language)}
                    className="text-primary hover:underline text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Play
                  </button>
                </div>
                <p className="text-sm text-foreground leading-relaxed">
                  {currentAudit.sellerExplanation}
                </p>
              </div>
              <p className="text-xs text-muted-foreground mt-3 pt-2.5 border-t border-secondary/30">
                <strong className="text-foreground">Action:</strong> {currentAudit.recommendedAction}
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Link
              href="/review"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Proceed to Seller Review Queue
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      )}

      {isWebcamOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border w-full max-w-lg rounded-2xl overflow-hidden shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="font-display font-semibold text-foreground text-base flex items-center gap-2">
                <Camera className="w-4 h-4 text-primary" />
                Live Camera Capture ({webcamTarget === 'dispatch' ? 'Dispatch Twin' : 'Return Intake'})
              </h4>
              <button onClick={stopWebcam} className="text-xs font-semibold text-muted-foreground hover:text-foreground">
                Cancel
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
            <div className="flex gap-2.5">
              <button
                onClick={captureWebcamSnapshot}
                className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-xs flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Capture Snapshot
              </button>
              <button
                onClick={stopWebcam}
                className="px-4 py-2.5 rounded-xl bg-muted text-foreground text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {isBarcodeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 backdrop-blur-xs p-4">
          <div className="bg-card border border-border w-full max-w-lg rounded-2xl overflow-hidden shadow-xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="font-display font-semibold text-foreground text-base flex items-center gap-2">
                <Barcode className="w-4 h-4 text-primary" />
                Scan Product / AWB Barcode ({barcodeTarget === 'dispatch' ? 'Dispatch' : 'Return'})
              </h4>
              <button
                onClick={() => setIsBarcodeOpen(false)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <div id="qr-reader" className="w-full rounded-xl overflow-hidden bg-black/90 min-h-[200px]" />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSnapBarcodeFrame}
                disabled={isLookingUpBarcode}
                className="flex-1 py-2 px-3 rounded-xl bg-secondary/25 text-primary border border-secondary/40 hover:bg-secondary/35 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                Snap Frame &amp; Read with AI
              </button>
              <label className="flex-1 py-2 px-3 rounded-xl bg-card-elevated border border-border hover:border-secondary text-foreground text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-primary" />
                Upload Barcode Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadBarcodePhoto}
                  className="hidden"
                />
              </label>
            </div>

            {isLookingUpBarcode && (
              <div className="p-3 rounded-xl bg-secondary/15 border border-secondary/35 text-xs text-primary font-semibold flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" />
                Scanning barcode &amp; fetching product information...
              </div>
            )}

            {barcodeCamError && (
              <p className="text-[11px] text-warning bg-warning-bg px-3 py-2 rounded-lg">
                {barcodeCamError}
              </p>
            )}

            {scannedProduct && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  scannedProduct.found
                    ? 'bg-success-bg/70 border-success/30'
                    : 'bg-warning-bg/70 border-warning/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground flex items-center gap-1.5">
                    {scannedProduct.found ? (
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-warning" />
                    )}
                    {scannedProduct.found ? 'Product Info Retrieved & Applied!' : 'Barcode Read (Not in Public Catalog)'}
                  </span>
                  <span className="text-[10px] font-mono-tabular uppercase px-2 py-0.5 rounded bg-card border border-border text-muted-foreground">
                    {scannedProduct.source}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {scannedProduct.imageBase64 && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={scannedProduct.imageBase64}
                      alt={scannedProduct.skuName || scannedProduct.barcode}
                      className="w-12 h-12 rounded-lg border border-border bg-white object-contain shrink-0"
                    />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono-tabular font-semibold text-primary">
                      Code: {scannedProduct.barcode}
                    </div>
                    {scannedProduct.skuName && (
                      <div className="font-semibold text-foreground truncate">
                        {scannedProduct.skuName}
                      </div>
                    )}
                    <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                      {scannedProduct.category && <span>Category: {scannedProduct.category}</span>}
                      {scannedProduct.estimatedWeightGrams && (
                        <span>• Weight: {scannedProduct.estimatedWeightGrams}g</span>
                      )}
                      {scannedProduct.estimatedPriceINR && (
                        <span>• Est. MRP: ₹{scannedProduct.estimatedPriceINR}</span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsBarcodeOpen(false)}
                  className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                >
                  Done — Use Details in Form
                </button>
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-border">
              <label className="block text-xs font-semibold text-muted-foreground">
                Or Enter / Scan USB Barcode Number &amp; Fetch Product Info
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. 8901491101837 or AWB-IN-78432156"
                  value={manualBarcode}
                  onChange={(e) => setManualBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && manualBarcode.trim()) {
                      lookupAndApplyBarcode(manualBarcode.trim(), undefined, false);
                    }
                  }}
                  className="flex-1 bg-card-elevated border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono-tabular text-foreground focus:outline-none focus:ring-2 focus:ring-secondary"
                />
                <button
                  type="button"
                  disabled={!manualBarcode.trim() || isLookingUpBarcode}
                  onClick={() => lookupAndApplyBarcode(manualBarcode.trim(), undefined, false)}
                  className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40"
                >
                  Lookup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
