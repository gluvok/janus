import { LoginForm } from "@/components/login-form";

export const layout = "!standalone";

export default function LoginPage() {
  return (
    <div className="flex min-h-svh w-full flex-col items-center justify-center bg-background p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-2 self-center text-center">
          <img
            src="/logo.png"
            alt="Mesto Logo"
            width={48}
            height={48}
            loading="eager"
            fetchPriority="high"
            className="size-12 rounded-lg object-contain drop-shadow-xs dark:bg-[#f4efe4]/90 dark:p-1"
          />
          <div className="flex flex-col">
            <span className="font-heading text-base font-bold tracking-tight text-foreground">
              Mesto
            </span>
            <span className="text-xs text-muted-foreground">Automations Platform</span>
          </div>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
