import { Progress } from "@/components/ui/progress";
import { remainingUsage, usageMessage } from "@/lib/usage";

// "You have X of N ... remaining today (resets at 12:00 AM WAT)"
export function DailyUsageMeter({ used, limit, noun }: { used: number; limit: number; noun: string }) {
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-sm">{usageMessage(used, limit, noun)}</p>
      <Progress className="mt-2" value={percent} />
      <p className="mt-1 text-xs text-muted-foreground">
        {used} used today · {remainingUsage(used, limit)} remaining
      </p>
    </div>
  );
}
