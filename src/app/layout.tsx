import type { Metadata } from "next";
import { Fraunces, Work_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import VoltarAoTopo from "./components/VoltarAoTopo";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });
const workSans = Work_Sans({ subsets: ["latin"], variable: "--font-work-sans" });
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Controle de Dispositivos — UTIN Canoas",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${fraunces.variable} ${workSans.variable} ${plexMono.variable}`}
    >
      <body className="font-sans antialiased">
        {children}
        <VoltarAoTopo />
      </body>
    </html>
  );
}