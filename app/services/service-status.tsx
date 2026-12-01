import { formatDistanceToNow } from "date-fns";
import { getServerSession } from "@/lib/auth";
import { getServiceStatus, type CenterFeed, type PlatformCheck } from "@/lib/service-status";
import { cn } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;

type SealTone = "well" | "quiet" | "empty" | "down";

const SEAL_TONE_CLASSES: Record<SealTone, string> = {
  well: "border-primary text-primary",
  quiet: "border-muted-foreground/60 text-muted-foreground",
  empty: "border-dashed border-muted-foreground/50 text-muted-foreground",
  down: "border-terracotta text-terracotta",
};

/** Hanko-style seal. Decorative: the status is always written out beside it. */
function Seal({ mark, tone }: { mark: string; tone: SealTone }) {
  return (
    <span
      aria-hidden="true"
      lang="ja"
      className={cn(
        "flex size-9 shrink-0 -rotate-3 items-center justify-center rounded-[3px] border-2 text-2xs leading-none font-bold [writing-mode:vertical-rl]",
        SEAL_TONE_CLASSES[tone],
      )}
    >
      {mark}
    </span>
  );
}

function StatusRow({
  seal,
  name,
  status,
  figure,
}: {
  seal: React.ReactNode;
  name: React.ReactNode;
  status: string;
  figure?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      {seal}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-foreground">{name}</span>
          <span className="text-xs text-muted-foreground">{status}</span>
        </div>
        {figure && <span className="shrink-0 text-xs text-muted-foreground">{figure}</span>}
      </div>
    </li>
  );
}

function PlatformRow({
  name,
  check,
  downStatus,
}: {
  name: string;
  check: PlatformCheck;
  downStatus: string;
}) {
  return (
    <StatusRow
      seal={<Seal mark={check.ok ? "正常" : "不通"} tone={check.ok ? "well" : "down"} />}
      name={name}
      status={check.ok ? "Operational" : downStatus}
      figure={
        check.ok ? (
          <>
            Answered in <span className="font-medium text-foreground">{check.latencyMs} ms</span>
          </>
        ) : undefined
      }
    />
  );
}

function isReceiving(feed: CenterFeed): boolean {
  return feed.lastReadingAt !== null && Date.now() - Date.parse(feed.lastReadingAt) < DAY_MS;
}

function FeedRow({ feed }: { feed: CenterFeed }) {
  const name = (
    <>
      <span className="font-mono text-xs font-normal text-muted-foreground">#{feed.id}</span>{" "}
      {feed.name}
    </>
  );

  if (feed.unavailable) {
    return (
      <StatusRow
        seal={<Seal mark="不通" tone="down" />}
        name={name}
        status="Couldn't read this center's feed. Check again in a moment."
      />
    );
  }

  if (feed.lastReadingAt === null) {
    return (
      <StatusRow
        seal={<Seal mark="未着" tone="empty" />}
        name={name}
        status="No automatic readings yet"
      />
    );
  }

  const receiving = isReceiving(feed);
  // A device clock running fast must not read as "in 13 minutes".
  const lastReadingMs = Math.min(Date.parse(feed.lastReadingAt), Date.now());
  const lastReading = formatDistanceToNow(new Date(lastReadingMs), { addSuffix: true });
  return (
    <StatusRow
      seal={<Seal mark={receiving ? "稼働" : "待機"} tone={receiving ? "well" : "quiet"} />}
      name={name}
      status={`${receiving ? "Receiving" : "Quiet"}, last reading ${lastReading}`}
      figure={
        <>
          <span className="font-medium text-foreground">
            {feed.readingsLast24h.toLocaleString("en-IN")}
          </span>{" "}
          {feed.readingsLast24h === 1 ? "reading" : "readings"} in 24 hours
        </>
      }
    />
  );
}

function getSummary(centers: CenterFeed[] | null, platformOk: boolean): string {
  if (centers === null) return "Mesto can't reach its database right now.";
  const receiving = centers.filter(isReceiving).length;
  const feeds =
    centers.length === 0
      ? "This factory has no centers yet."
      : receiving === centers.length
        ? `All ${centers.length} centers sent readings in the last 24 hours.`
        : `${receiving} of ${centers.length} centers sent readings in the last 24 hours.`;
  return platformOk ? feeds : `${feeds} Photo storage is not responding.`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h2 className="border-b-2 border-foreground pb-1.5 font-heading text-sm font-semibold text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

export async function ServiceStatusPanel() {
  const session = await getServerSession();
  if (!session) return null;

  const { database, storage, centers } = await getServiceStatus(session.factory.id);

  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-xl font-heading text-xl leading-snug font-semibold tracking-tight text-foreground sm:text-2xl">
        {getSummary(centers, storage.ok)}
      </p>

      <Section title="Platform">
        <ul className="divide-y divide-border/75">
          <PlatformRow
            name="Database"
            check={database}
            downStatus="Not responding. Records can't be read or saved."
          />
          <PlatformRow
            name="Photo storage"
            check={storage}
            downStatus="Not responding. Photos can't be uploaded or shown."
          />
        </ul>
      </Section>

      {centers !== null && (
        <Section title="Center feeds">
          {centers.length === 0 ? (
            <p className="py-3 text-xs text-muted-foreground">
              Centers appear here once they are added to this factory.
            </p>
          ) : (
            <ul className="divide-y divide-border/75">
              {centers.map((feed) => (
                <FeedRow key={feed.id} feed={feed} />
              ))}
            </ul>
          )}
          <p className="border-t border-border/75 pt-3 text-2xs text-muted-foreground">
            A feed is judged by its last automatic reading. Mesto can&apos;t see whether a
            weighbridge device is switched on.
          </p>
        </Section>
      )}
    </div>
  );
}
