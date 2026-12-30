import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'ترب‌ویلا: فراجستجوی قیمت تمام‌شده و هندسه مکانی ویلاهای کردان',
  description:
    'مقایسه قیمت تمام‌شده واقعی، آربیتراژ ۴ پلتفرم، تقاطع هندسی موقعیت مکانی و حقیقت‌سنجی نظرات ویلاهای استخردار محور کردان و سهیلیه',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="antialiased">{children}</body>
    </html>
  );
}
