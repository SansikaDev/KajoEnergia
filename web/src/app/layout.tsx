import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kajo Energia · Support Email Routing",
  description:
    "GAIK UC10 demo: summarise customer support emails and route them to the right team.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
