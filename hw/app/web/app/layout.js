import "./globals.css";

export const metadata = {
  title: "RoadCount · ข้อ 1 (CWN ID15)",
  description: "ระบบจะนับรถยนต์ รถบัส และรถบรรทุก พร้อมประเมินความหนาแน่นให้อัตโนมัติ",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
