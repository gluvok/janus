import { useShared } from "@void/react";

// ponytail: stub until U10 ports the dashboard page.
export default function Home() {
  const { user } = useShared();

  return (
    <div className="p-6">
      <h1 className="text-lg font-semibold">Home</h1>
      <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
    </div>
  );
}
