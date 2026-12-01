import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rally 21 · Sảnh đấu cầu lông",
  description: "Cầu lông 1v1 & 2v2 trên sân dọc 2.5D. Tạo phòng, thoại mic và tranh tài đến 21 điểm.",
  icons: { icon: "/court/shuttle.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#101015",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
