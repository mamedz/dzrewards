
import "./globals.css";
import "./dz-refresh.css";
import "./dz-theme.css";
import SiteHeader from "../components/SiteHeader";
import AdBlockGuard from "../components/AdBlockGuard";
import { LocaleProvider } from "../components/LocaleProvider";
import { BrandProvider } from "../components/BrandProvider";
import DesignThemeProvider from "../components/DesignThemeProvider";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata = {
  title: "DZ Rewards",
  description: "منصة المكافآت الجزائرية",
  icons: {
    icon: "/brand/dz-rewards-logo.svg",
    shortcut: "/brand/dz-rewards-logo.svg",
    apple: "/brand/dz-rewards-logo.svg",
  },
  other: { "offerwall-verification": "ow-330157190d784e7d1988" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6248505352568833" crossOrigin="anonymous"></script>
      </head>
      <body>
        <BrandProvider>
          <DesignThemeProvider>
            <LocaleProvider><AdBlockGuard /><SiteHeader />{children}</LocaleProvider>
          </DesignThemeProvider>
        </BrandProvider>
      </body>
    </html>
  );
}
