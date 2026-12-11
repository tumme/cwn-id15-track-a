import "./globals.css";

export const metadata = {
  title: "BloodCount · Teaching CWN",
  description: "ส่งชุดภาพสเมียร์เลือด (BloodCount)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
