# Broker Ledger

Mobile-friendly PWA for rice and grain brokerage firms in Gujarat, India. Replaces paper contract books with fast daily deal entry, per-firm contract numbering, paper-style Contract Note PDFs (English / Gujarati / Hindi), photo attachments, brokerage (dalali) payment tracking, financial-year reporting, and March year-end closing.

## Features (Phase 1)

- **Multi-Firm Support**: Meghna Brokers (`MB`), Meet Broker (`MEET`), Pooja Canvassing (`PC`), Abhi Canvassing (`AC`) — each with its own header, logo, Hindi/Gujarati terms, and per-financial-year contract number series.
- **Role-Based Access & Audit Trail**: `OWNER` (all firms, reports, settings, users, backups) and `STAFF` (assigned firms only). Soft deletions and full edit/delete audit log.
- **Fast Deal Entry & Mobile Kabala Scanner**: Large mobile-friendly inputs, **Scan Paper Kabala** (camera/photo OCR via Gemini Vision API for printed Hindi + handwritten Gujarati receipts & Gujarati digits `૦-૯`), searchable Seller/Buyer/Item dropdowns, inline "+ Add New Party", "Duplicate Last Deal", auto kg/quintal & deal value math, dual-rate (`Seller Rate` + optional `Buyer Rate`), configurable rate units (`Per Quintal`, `Per 20 kg / Mann`, `Per kg`), condition quick-picks, and photo upload / camera capture.
- **Contract PDF, Print & WhatsApp Share**: Server-side A4 PDF generation using bundled Noto Sans, Noto Sans Gujarati, and Noto Sans Devanagari fonts, plus Web Share API / WhatsApp summary sharing.
- **Brokerage (Dalali) Ledger**: Configurable per deal (`% of value`, `₹ per bag`, `₹ per quintal`; paid by Seller, Buyer, or Both), partial payment recording, payment date & mode tracking.
- **Reports & Year-End Closing**: Daily, Monthly, Financial Year (Apr–Mar), Party Statement, Item Summary, Firm Summary, Brokerage Received vs Pending, and March Year-End Closing report — exportable to Excel (`.xlsx`) and PDF.
- **Configurable Business Rules & Backups**: All rules (FY start month, default rate unit, brokerage basis/rate/payer, contract numbering pattern, rounding, payment modes) configurable in **Settings**. Automated daily DB + JSON backups plus manual full Excel/JSON export.

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4 (PWA)
- **Database**: SQLite via Prisma ORM (can switch to PostgreSQL by updating `prisma/schema.prisma` provider and `DATABASE_URL`)
- **PDF Generation**: Headless Chromium (`puppeteer-core`) with bundled `@fontsource/noto-sans`, `@fontsource/noto-sans-gujarati`, and `@fontsource/noto-sans-devanagari`
- **Excel Export**: `exceljs`

## Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (already set up in .env for local dev)
cp .env.example .env

# 3. Create database & seed sample data (4 firms, items, parties, deals, owner/staff users)
npx prisma db push
npx tsx prisma/seed.ts

# 4. Run tests
npm test

# 5. Start development server
npm run dev
```

Open `http://localhost:3000`.

### Default Seed Accounts

- **Owner** (all firms, settings, reports, backups): `owner` / `owner123`
- **Staff** (assigned to Meghna Brokers & Meet Broker): `staff` / `staff123`

> Change these passwords in **Settings → Users & Firm Access** before deploying to production.

## Production & HTTPS Setup (Fast Mobile + Desktop Access)

1. `AUTH_SECRET` in `.env` should be a strong random string (rotated automatically or replaced before deploying).
2. Ensure Chrome/Chromium/Edge is available on the server for server-side PDF rendering, or set `PDF_CHROME_PATH` in `.env` (e.g., `/usr/bin/chromium` on Linux).
3. Persist `./storage` (uploaded photos and backups) and `prisma/dev.db` (or point `DATABASE_URL` to a managed PostgreSQL instance and update `provider = "postgresql"` in `prisma/schema.prisma`).
4. Build and run in fast production mode + HTTPS tunnel (using `cloudflared`):
   ```powershell
   npm run build
   .\start-https.ps1
   ```
   This starts the pre-compiled Next.js production server on port `3000` and opens a free `https://...trycloudflare.com` link for secure mobile PWA install, camera access, and WhatsApp PDF sharing.

