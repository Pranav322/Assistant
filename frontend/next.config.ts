import type { NextConfig } from "next";

function getApiOrigin(): string {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8001/api/v1";

  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return "http://localhost:8001";
  }
}

// While the backend is offline, routes that need it show the waitlist instead.
// Keep in sync with lib/waitlist.ts (same env var, same default).
const waitlistMode = process.env.NEXT_PUBLIC_WAITLIST_MODE !== "off";
const waitlistRedirects = [
  "/auth/:path*",
  "/projects",
  "/projects/:path*",
  "/billing",
  "/billing/:path*",
  "/chat/:path*",
].map((source) => ({ source, destination: "/waitlist", permanent: false }));

const apiOrigin = getApiOrigin();
const connectSrc = ["'self'", apiOrigin];

if (apiOrigin.startsWith("http://")) {
  connectSrc.push(apiOrigin.replace("http://", "ws://"));
}

if (apiOrigin.startsWith("https://")) {
  connectSrc.push(apiOrigin.replace("https://", "wss://"));
}

const buildCsp = (frameAncestors: string) => `
    default-src 'self';
    connect-src ${connectSrc.join(" ")} https://api.razorpay.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://lumberjack.razorpay.com;
    script-src 'self' 'unsafe-eval' 'unsafe-inline' https://www.googletagmanager.com https://checkout.razorpay.com https://apis.google.com https://www.gstatic.com https://*.firebaseapp.com;
    style-src 'self' 'unsafe-inline';
    img-src 'self' blob: data: https:;
    media-src 'self' https://pub-45254b84e2fa4807b488766ecf42a2b8.r2.dev;
    font-src 'self' data:;
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://apis.google.com https://*.firebaseapp.com;
    frame-ancestors ${frameAncestors};
    upgrade-insecure-requests;
`;

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.contextly.live" }],
        destination: "https://contextly.live/:path*",
        permanent: true,
      },
      ...(waitlistMode ? waitlistRedirects : []),
    ];
  },

  async headers() {
    const sharedHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
      },
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
    ];

    return [
      // /widget is embedded in iframes on customer sites, so it must be frameable.
      // Origin checks are enforced by the widget token (allowed_origins), not framing headers.
      {
        source: "/widget",
        headers: [
          {
            key: "Content-Security-Policy",
            value: buildCsp("*").replace(/\n/g, ""),
          },
          ...sharedHeaders,
        ],
      },
      {
        source: "/((?!widget$|widget/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: buildCsp("'none'").replace(/\n/g, ""),
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          ...sharedHeaders,
        ],
      },
    ];
  },
};

export default nextConfig;
