/** Pages that stand alone, without the dashboard sidebar: login and the onboarding panel. */
export default function StandaloneLayout({ children }: { children: React.ReactNode }) {
  return <main className="size-full">{children}</main>;
}
