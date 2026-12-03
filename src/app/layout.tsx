import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz"] });

export const metadata: Metadata = {
  title: { default: "LendLoop · Borrow what you need. Lend what you don't.", template: "%s · LendLoop" },
  description: "A neighbourhood tool-lending board: list a drill, borrow a ladder, give it back on time.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#171738" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable} h-full`}>
      <body className="min-h-full font-sans">
        <ClerkProvider
          appearance={{
            variables: {
              colorPrimary: "#3423A6",
              colorForeground: "#1F1F3D",
              colorMutedForeground: "#5B5B7A",
              colorDanger: "#B42318",
              colorBackground: "#FFFFFF",
              borderRadius: "0.25rem",
              fontFamily: "var(--font-inter)",
            },
          }}
        >
          <ConvexClientProvider>
            <ToastProvider>{children}</ToastProvider>
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
