import { Instrument_Sans, Inter, Red_Hat_Mono } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import GlobalToaster from "@/components/GlobalToaster";
import "sonner/dist/styles.css";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument",
  display: "swap"
});

const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-mono",
  display: "swap"
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap"
});

export const metadata = {
  title: "MFG ERP | Meldima Comfort Pvt. Ltd.",
  description: "Plan, produce and deliver from one connected manufacturing workspace."
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${redHatMono.variable} ${inter.variable}`}
    >
      <body>
        <AuthProvider>
          {children}
          <GlobalToaster />
        </AuthProvider>
      </body>
    </html>
  );
}
