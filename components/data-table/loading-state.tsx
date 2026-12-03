import { Spinner } from "@/components/ui/spinner";

export function LoadingState() {
  return (
    <div className="flex flex-1 min-h-0 h-full w-full items-center justify-center">
      <Spinner className="size-6 text-primary" />
    </div>
  );
}
