
import "./globals.css";

export const metadata = {
  title: "DZ Rewards",
  description: "منصة المكافآت الجزائرية",
  other: {
    "offerwall-verification": "ow-330157190d784e7d1988",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
