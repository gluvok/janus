import { Logout03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { fetch, FetchError } from "void/client";
import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useSession } from "@/stores/session";

const loadDashboard = () => fetch("/api/dashboard");
type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;
type Summary = DashboardData["automatic"];
type Weighment = Summary["recent"][number] & { source: string };

const kg = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const when = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function Dashboard() {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const signedOut = useSession((s) => s.signedOut);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDashboard()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof FetchError && e.status === 401) {
          signedOut();
          toast.add({ type: "info", description: "Your session has ended. Sign in again." });
        } else setError("Could not load your factory's data");
      });
    return () => {
      cancelled = true;
    };
  }, [signedOut]);

  async function onLogout() {
    const error = await logout();
    if (error) toast.add({ type: "error", description: error });
    else toast.add({ type: "success", description: "Signed out" });
  }

  const recent: Weighment[] = data
    ? [
        ...data.automatic.recent.map((w) => ({ ...w, source: "Automatic" })),
        ...data.manual.recent.map((w) => ({ ...w, source: "Manual" })),
      ].sort((a, b) => b.inTime.localeCompare(a.inTime))
    : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex flex-col gap-1">
          {data ? (
            <h1 className="text-2xl font-semibold">{data.factory.name}</h1>
          ) : (
            <Skeleton className="h-8 w-48" />
          )}
          <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
        </div>
        <Badge variant="secondary">{user?.role}</Badge>
        <Button variant="outline" className="ml-auto" onClick={onLogout}>
          <HugeiconsIcon icon={Logout03Icon} strokeWidth={2} data-icon="inline-start" />
          Log out
        </Button>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!data && !error && <DashboardSkeleton />}

      {data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              title="Centers"
              value={String(data.centers.length)}
              detail={data.centers.map((c) => c.name).join(", ")}
            />
            <Stat
              title="Entries"
              value={kg.format(data.automatic.entries + data.manual.entries)}
              detail={`${data.automatic.entries} automatic · ${data.manual.entries} manual`}
            />
            <Stat
              title="Weighments"
              value={kg.format(data.automatic.weighments + data.manual.weighments)}
              detail={`${data.automatic.weighments} automatic · ${data.manual.weighments} manual`}
            />
            <Stat
              title="Net weight"
              value={`${kg.format(data.automatic.netKg + data.manual.netKg)} kg`}
              detail="Excludes void weighments"
            />
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Latest weighments</h2>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No weighments yet.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {recent.map((w) => (
                  <WeighmentCard key={`${w.source}-${w.id}`} weighment={w} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle className="text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardFooter>
        <p className="truncate text-sm text-muted-foreground">{detail}</p>
      </CardFooter>
    </Card>
  );
}

function WeighmentCard({ weighment: w }: { weighment: Weighment }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{w.plate}</CardTitle>
        <CardDescription>
          {w.inCenter === w.outCenter ? w.inCenter : `${w.inCenter} → ${w.outCenter}`}
        </CardDescription>
        <CardAction className="flex gap-1">
          <Badge variant="outline">{w.source}</Badge>
          <Badge variant={w.type === "void" ? "destructive" : "secondary"}>{w.type}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <Figure label="Gross" value={w.gross} />
          <Figure label="Tare" value={w.tare} />
          <Figure label="Net" value={w.net} />
        </dl>
        {w.photos.length > 0 && (
          <div className="grid grid-cols-4 gap-2">
            {w.photos.map((key) => (
              <img
                key={key}
                src={`/api/photos/${key}`}
                alt={`${w.plate} photo`}
                loading="lazy"
                className="aspect-square w-full rounded-md object-cover"
              />
            ))}
          </div>
        )}
      </CardContent>
      <CardFooter>
        <p className="text-xs text-muted-foreground">
          In {when.format(new Date(w.inTime))} · Out {when.format(new Date(w.outTime))}
        </p>
      </CardFooter>
    </Card>
  );
}

function Figure({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value === null ? "—" : `${kg.format(value)} kg`}</dd>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-32" />
      ))}
    </div>
  );
}
