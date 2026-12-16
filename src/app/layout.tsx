import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PageCheck",
  description: "PageCheck Next.js migration baseline",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
