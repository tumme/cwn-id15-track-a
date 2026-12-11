import "./globals.css";

export const metadata = {
  title: "CoolerCheck · Teaching CWN",
  description: "ส่งชุดภาพกล้องในตู้แช่ (CoolerCheck)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  );
}
