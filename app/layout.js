import "./globals.css";

export const metadata = {
  title: "DZ Rewards",
  description: "منصة المكافآت الجزائرية",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
