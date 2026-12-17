import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "پیج‌چک | انتخاب آگاهانه",
  description: "تجربه‌ی واقعی خریداران از فروشگاه‌های آنلاین",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
