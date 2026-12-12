import "@/styles.css";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-svh bg-background">{children}</main>;
}
