import { SITE_URL } from "../lib/site-config";

export default function robots() {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard", "/wallet", "/profile", "/referrals", "/community", "/admin/", "/login", "/register", "/offers"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
