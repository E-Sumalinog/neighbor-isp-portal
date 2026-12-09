import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Neighbor ISP Portal",
  description: "PPPoE subscriber billing and MikroTik RouterOS management",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            className:
              "!bg-white !text-slate-900 !border !border-slate-200 !shadow-md !text-xs !font-medium",
          }}
        />
      </body>
    </html>
  );
}