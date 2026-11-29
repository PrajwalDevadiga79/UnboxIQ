# UnboxIQ (ReturnKavach) — Multimodal AI Return-Inspection & Marketplace Claim Copilot

> Built for Indian MSME & D2C E-Commerce Sellers to prevent return abuse and automate SAFE-T / SPF / Meesho reimbursement claims at **₹0 API and infrastructure cost**.

---

## 🌟 The Core Problem
Indian marketplace sellers lose up to 18% of their margins to return abuse:
- **Wrong-item swaps:** A cheap t-shirt is sent back instead of a ₹1,299 designer kurta.
- **Missing tags & worn returns:** Festive lehengas worn for one event and returned with cut tags.
- **Empty / Light boxes:** Delivery returns arriving with missing products or accessories.
- **Rejected Marketplace Claims:** Amazon (SAFE-T), Flipkart (SPF), and Meesho reject claims over technicalities (exceeded video duration, missing AWB label close-up, non-English dispute drafts, or missed filing deadlines).

---

## 🚀 Key Features

### 1. Global Header & 1-Click "Apni Language" Toggle
- **Languages Supported:** English, हिन्दी (Hindi/Hinglish), and ಕನ್ನಡ (Kannada).
- **Localized Workflow:** Form inputs, audit findings, and voice readouts are rendered in the seller's language, while formal marketplace claim exports are in strict, compliant, factual English.
- **Live AI / Offline Demo Mode:** Seamless toggle between real Gemini 2.0 API calls and deterministic pre-computed responses so live mentor/judge presentations never fail if Wi-Fi drops or free quotas trigger.

### 2. Tab 1: Warehouse Scan & Multi-Signal AI Audit
- **Dispatch Digital Twin Logger:** Records a 10-second packing baseline (Order ID, AWB barcode scanner with `html5-qrcode` & manual entry, SKU category, item value, dispatch weight, and verified tag status).
- **Return Unboxing Intake & Video Validator:** Client-side HTML5 `<video>` + `<canvas>` extractor that verifies Amazon SAFE-T rules (`≤ 90 seconds`, `≤ 250 MB`) and extracts **4 compliance keyframes**:
  1. *Frame 1:* Shipping/return label & barcode on sealed box
  2. *Frame 2:* Sealed parcel condition & weighing scale check
  3. *Frame 3:* Newly revealed item inside opened parcel
  4. *Frame 4:* Close-up of brand tag, seal, fabric texture, or visible defect
- **Deterministic Weight-Delta Engine:** Calculates exact gram difference and flags drops/spikes `> 8%` as high fraud risk.
- **Multi-Signal AI Verdict Card:** Evaluates 4 independent signals (Item Identity Swap, Condition & Tag, Label & Evidence OCR, Weight-Delta) with 0–100% confidence meter, bulleted visual diffs, and native browser Text-to-Speech audio summary (`speechSynthesis`).

### 3. Voice-First Warehouse & Seller Copilot ("Bol ke batao, form mat bharo")
- Built with browser-native Web Speech API (`window.SpeechRecognition` + `window.speechSynthesis`).
- **Hands-Free Warehouse Logging:** Understands spoken Hindi/Hinglish/Kannada/English:
  - *"Order 402, weight 320 gram, dispatch done"*
  - *"Return order 408, weight 92 gram"*
- **Seller Voice Q&A:**
  - *"Aaj kitne returns flagged hain?"* → Instantly counts disputes and navigates to the review queue.
  - *"Total recoverable amount kitna hai?"* → Speaks the exact recoverable ₹ total in the seller's language.

### 4. Tab 2: Seller Review Queue & ₹-Recovered Dashboard
- **KPI Summary Cards:** `Total ₹ Recoverable`, `Flagged Disputes Awaiting Review`, `Auto-Cleared Genuine Returns`, and `Manual Time Saved (~12 min/claim)`.
- **Fairness-First Human-in-the-Loop:** 1-click seller decisions (`Approve & Generate Claim` vs `Override: Genuine Restock`). Honest buyers are never auto-penalized.

### 5. Tab 3: One-Click Marketplace Claim Kit Generator
- **Portal Policy Guardrails:**
  - **Amazon India (SAFE-T):** 15-day filing countdown, 3-business-day reply window, unedited video `< 90s / < 250 MB` validation, and exact SAFE-T reason code mapping.
  - **Flipkart (SPF):** 14-day filing window, 7-day reopen countdown, 3+ angle photos, and VMS video readiness.
  - **Meesho Supplier Panel:** Unbroken open-box video checklist and structured claim summary.
- **Outputs:**
  - Copy-ready factual English dispute draft.
  - **Downloadable Side-by-Side Evidence PDF (`jspdf`)** with Order/AWB metadata, timestamps, visual side-by-side diff, weight delta table, and compliance checklist.

### 6. Tab 4: Store-Grounded Pre-Return Shopper Assistant
- Buyer can select their Order ID and ask questions via text or voice.
- Grounded in store return policy + the order's specific Dispatch Digital Twin (reminding buyers that original brand tags were verified at packing, preventing accidental tag-missing disputes before shipping).

---

## 💻 Tech Stack (₹0 Zero-Card Architecture)
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `lucide-react`.
- **AI SDK:** `@google/genai` (`gemini-2.0-flash` primary with fallback).
- **Client Media:** HTML5 Video + Canvas keyframe extractor, `jspdf` for PDF generation, Web Speech API for voice recognition & speech synthesis.
- **State & Seed Data:** `zustand` with `localStorage` persistence, pre-seeded with 4 realistic Indian e-commerce cases (illustrated via crisp SVG/Canvas data URIs):
  1. `ORD-402`: **Suspected Swap** (Navy Kurta, 410g → Grey T-Shirt, 285g)
  2. `ORD-405`: **Missing Tag / Wear** (Crimson Lehenga, 650g → Cut tag & stain, 642g)
  3. `ORD-408`: **Empty Box / Weight Mismatch** (Earbuds, 240g → Empty box, 92g)
  4. `ORD-411`: **Verified Match** (UK-9 Shoes, 860g → Unworn, 855g — Auto-Cleared)

---

## 🏃 Running the Application

```bash
# 1. Install dependencies (already installed)
npm install

# 2. Build production assets (validated: 0 errors)
npm run build

# 3. Start production server
npm start
# App runs at: http://localhost:3000
```
