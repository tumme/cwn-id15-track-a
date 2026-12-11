import "./globals.css";

export const metadata = {
  title: "BloodCount · ศูนย์ควบคุมจราจร",
  description: "ข้อ 1 BloodCount — นับรถจากภาพถนน (Teaching CWN)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
