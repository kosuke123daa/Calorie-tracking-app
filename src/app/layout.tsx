import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "カロリー記録 | Calorie Tracker",
  description: "毎日の摂取カロリーを記録してグラフで確認するアプリ",
  // Name and look when saved to the iPhone home screen (icon: app/apple-icon.png).
  appleWebApp: {
    title: "カロリー",
    capable: true,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
