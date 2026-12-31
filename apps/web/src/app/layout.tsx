import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';

import './globals.css';

const vazirmatn = localFont({
  src: './fonts/Vazirmatn-Variable.woff2',
  weight: '100 900',
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ترب‌ویلا | مقایسه قیمت واقعی ویلاهای کردان در ۴ سایت',
  description:
    'مقایسه قیمت تمام‌شده واقعی، کشف اختلاف قیمت بین جاجیگا، شب، اتاقک و جاباما و راستی‌آزمایی نظرات ویلاهای کردان و سهیلیه',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
