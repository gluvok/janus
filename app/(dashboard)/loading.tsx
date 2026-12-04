import { LoadingState } from "@/components/data-table/loading-state";

/** Shown inside the app shell while a page that wasn't prefetched is fetched from the server. */
export default function Loading() {
  return <LoadingState />;
}
