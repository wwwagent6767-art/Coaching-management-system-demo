import type {Metadata} from 'next';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Expert Education Point - Coaching Management System',
  description: 'Comprehensive coaching institute management platform with role-based portals for Admin, Students, and Parents, featuring attendance, fee management, digital ID cards, study materials, homework, and bilingual support.',
  openGraph: {
    title: 'Expert Education Point - Coaching Management System',
    description: 'Comprehensive coaching institute management platform with role-based portals for Admin, Students, and Parents, featuring attendance, fee management, digital ID cards, study materials, homework, and bilingual support.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Expert Education Point - Coaching Management System',
    description: 'Comprehensive coaching institute management platform with role-based portals for Admin, Students, and Parents, featuring attendance, fee management, digital ID cards, study materials, homework, and bilingual support.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
