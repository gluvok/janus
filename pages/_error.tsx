import { useRouter, type ErrorPageProps } from "@void/react";

import { PageErrorFallback } from "@/components/app-shell/page-error-fallback";

/** The root error page; it also stands in for the migration's global-error. */
export default function ErrorPage({ error }: ErrorPageProps) {
  const router = useRouter();

  // Fetches the page's loader again, so a failed load can recover without a reload.
  return <PageErrorFallback status={error.status} onRetry={() => void router.refresh()} />;
}
