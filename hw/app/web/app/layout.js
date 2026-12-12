import "./globals.css";

export const metadata = {
  title: "SiteGate · ข้อ 7 (CWN ID15)",
  description: "ระบบจะตรวจจับคนงานและอุปกรณ์เซฟตี้ (หมวก / หน้ากาก / เสื้อสะท้อนแสง) อัตโนมัติ",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
