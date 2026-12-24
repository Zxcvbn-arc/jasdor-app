import type { Metadata, Viewport } from "next";
import { Fredoka, Nunito } from "next/font/google";
import { Toaster } from "sonner";
import { CartProvider } from "@/context/CartContext";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-jasdor-manis",
  weight: ["400", "600", "700", "800"],
  display: "swap",
});

const fredoka = Fredoka({
  subsets: ["latin"],
  variable: "--font-jasdor-manis-display",
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "jasdor",
  description: "Aman & amanah, jaminan harga termurah, proses super cepat",
};

export const viewport: Viewport = {
  themeColor: "#f2fcf8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${nunito.variable} ${fredoka.variable}`}>
      <body
        className="m-0 bg-[#dff1ec] text-[#0f3b30] antialiased"
        style={{ fontFamily: 'var(--font-jasdor-manis), "Nunito", system-ui, sans-serif' }}
      >
        <CartProvider>
          {children}
          <Toaster
            position="top-center"
            duration={2000}
            toastOptions={{
              style: {
                background: "#0f3b30",
                color: "#ffffff",
                borderRadius: "999px",
                border: "none",
                fontWeight: 700,
                fontSize: "13px",
              },
            }}
          />
        </CartProvider>
      </body>
    </html>
  );
}
