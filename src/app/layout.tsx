import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Design Studio — HTML-Native Component & Page Tool",
  description:
    "Browser-based HTML/CSS design tool with strict Auto Layout, reusable components, live Google Fonts exploration, full SVG vector booleans, AI variations, and shareable prototypes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300..800;1,9..40,300..800&family=Instrument+Serif:ital@0;1&family=Inter:wght@300..800&family=JetBrains+Mono:wght@400..700&family=Playfair+Display:ital,wght@0,400..800;1,400..800&family=Plus+Jakarta+Sans:wght@400..800&family=Space+Grotesk:wght@400..700&family=Syne:wght@500..800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-[#e5e7ec] text-[#111827] selection:bg-[#4f46e5]/18 selection:text-[#111827] overflow-hidden">
        {children}
      </body>
    </html>
  );
}
