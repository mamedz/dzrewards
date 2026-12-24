
import "./globals.css";
import SiteHeader from "../components/SiteHeader";
import { LocaleProvider } from "../components/LocaleProvider";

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
      <body><LocaleProvider><SiteHeader />{children}</LocaleProvider></body>
    </html>
  );
}
