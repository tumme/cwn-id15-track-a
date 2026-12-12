import "./globals.css";

export const metadata = {
  title: "BloodCount · ข้อ 9 (CWN ID15)",
  description: "ระบบจะนับเม็ดเลือดแดง (RBC) เม็ดเลือดขาว (WBC) และเกล็ดเลือด (Platelets) อัตโนมัติ",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
