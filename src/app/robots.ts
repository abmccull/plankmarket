import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://www.plankmarket.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify",
          "/mfa",
          "/account-recovery",
          "/auth/",
          "/buyer/",
          "/seller/",
          "/admin/",
          "/dashboard/",
          "/settings/",
          "/messages/",
          "/offers/",
          "/notifications/",
          "/preferences/",
          "/pro/success",
          "/listings/*/checkout",
          "/api/",
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
