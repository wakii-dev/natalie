import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Học cùng Ms.Như',
  description:
    'Ứng dụng luyện từ vựng và nghe chính tả tiếng Anh Prepare 3 với chế độ gõ từ, nghe viết, trắc nghiệm và thẻ ghi nhớ.',
  openGraph: {
    title: 'Học cùng Ms.Như',
    description:
      'Ứng dụng luyện từ vựng tiếng Anh Cambridge Flyers với chế độ gõ từ, trắc nghiệm, thẻ ghi nhớ và phát âm chuẩn.',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#EFF8FF] text-[#0F2744] antialiased selection:bg-[#0EA5E9]/20 selection:text-[#0369A1]">
        {children}
      </body>
    </html>
  );
}
