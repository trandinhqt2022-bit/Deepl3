import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from 'sonner';

const inter = Inter({ 
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'DeepPDF - Dịch PDF chất lượng DeepL',
  description: 'Dịch PDF giữ nguyên định dạng với DeepL Document API. Nhanh chóng, bảo mật, chuyên nghiệp.',
  icons: {
    icon: '/favicon.ico',
  },
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="dark">
      <body className={`${inter.variable} font-sans antialiased bg-zinc-950 text-zinc-100`}>
        {children}
        <Toaster 
          position="top-center" 
          richColors 
          closeButton
          className="font-sans"
        />
      </body>
    </html>
  );
}
