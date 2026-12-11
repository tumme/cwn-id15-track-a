import "./globals.css";

export const metadata = {
  title: "SiteGate · Teaching CWN",
  description: "ส่งชุดภาพกล้องหน้าประตูไซต์ (SiteGate)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
