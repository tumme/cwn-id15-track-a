import "./globals.css";

export const metadata = {
  title: "RoadCount · ศูนย์ควบคุมจราจร",
  description: "ข้อ 1 RoadCount — นับรถจากภาพถนน (Teaching CWN)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
