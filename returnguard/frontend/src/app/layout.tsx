// src/app/layout.tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ReturnGuard | Anti-Fraud Inspection Platform',
  description:
    'Distributed anti-fraud & return inspection microservices engine — cloud-edge detection.',
  icons: { icon: '/favicon.ico' },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased bg-[#0a0f1e] text-slate-100 min-h-screen">
        {children}
      </body>
    </html>
  );
}
