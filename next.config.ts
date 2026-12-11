import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["nodemailer", "@electric-sql/pglite"],
  outputFileTracingIncludes: {
    "/": ["./migrations/**/*"],
    "/api/settings": ["./migrations/**/*"],
    "/api/notices": ["./migrations/**/*"],
    "/api/cron": ["./migrations/**/*"],
  },
};

export default nextConfig;
