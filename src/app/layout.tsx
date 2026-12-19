import type { Metadata, Viewport } from "next";
import { Montserrat, Source_Sans_3 } from "next/font/google";
import { PosProvider } from "@/components/pos/PosProvider";
import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
});

const display = Montserrat({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Thai Taaras POS",
  description: "Point of sale for Thai Taaras Wellness Spa in Los Baños, Masapang, and Bay.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Thai Taaras POS",
    description: "Point of sale for Thai Taaras Wellness Spa in Los Baños, Masapang, and Bay.",
    type: "website",
    siteName: "Thai Taaras POS",
  },
  twitter: {
    card: "summary_large_image",
    title: "Thai Taaras POS",
    description: "Point of sale for Thai Taaras Wellness Spa in Los Baños, Masapang, and Bay.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#79529B",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body className={sans.className}>
        <PosProvider>{children}</PosProvider>
      </body>
    </html>
  );
}
