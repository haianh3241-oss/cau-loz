import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cầu loz · Sảnh đấu cầu lông 2.5D",
  description: "Cầu lông 1v1 & 2v2 siêu mượt 60FPS. Đấu tập, tạo phòng P2P độ trễ thấp và thoại mic.",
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
