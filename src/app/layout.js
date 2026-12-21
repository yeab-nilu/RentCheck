import "./globals.css";

export const metadata = {
  title: "RentCheck",
  description: "Find, compare and verify rental homes in Ethiopia",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
