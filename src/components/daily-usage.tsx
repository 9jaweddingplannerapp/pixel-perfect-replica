import { Progress } from "@/components/ui/progress";
import { remainingUsage, usageMessage } from "@/lib/usage";

// "You have X of N ... remaining today (resets at 12:00 AM WAT)". A Couple Wedding Pass lifts the
// cap in the database, so the meter says so instead of counting down to a limit that no longer
// applies.
export function DailyUsageMeter({
  used,
  limit,
  noun,
  unlimited = false,
}: {
  used: number;
  limit: number;
  noun: string;
  unlimited?: boolean;
}) {
  if (unlimited) {
    return (
      <div className="rounded-xl border border-gold/40 bg-card px-4 py-3">
        <p className="text-sm">
          <strong>Unlimited {noun}</strong> with your Couple Wedding Pass — {used} used today, no daily limit.
        </p>
      </div>
    );
  }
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
