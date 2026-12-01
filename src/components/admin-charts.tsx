import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Count } from "@/lib/admin";

const GOLD = "#c9a24a";
const EMERALD = "#1d6b4f";
const INK = "#0f172a";

export function TrendChart({ data }: { data: { month: string; bookings: number; confirmed: number; gmv: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted-foreground">No bookings recorded yet.</p>;
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="trendRequests" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={EMERALD} stopOpacity={0.35} />
            <stop offset="100%" stopColor={EMERALD} stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="trendConfirmed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={GOLD} stopOpacity={0.4} />
            <stop offset="100%" stopColor={GOLD} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12 }} />
        <Area type="monotone" dataKey="bookings" name="Requests" stroke={EMERALD} fill="url(#trendRequests)" strokeWidth={2} />
        <Area type="monotone" dataKey="confirmed" name="Confirmed" stroke={GOLD} fill="url(#trendConfirmed)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarBreakdown({ data, color = EMERALD }: { data: Count[]; color?: string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>;
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={54} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12 }} />
        <Bar dataKey="count" name="Count" radius={[5, 5, 0, 0]}>
          {data.map((entry, i) => (
            <Cell key={entry.label} fill={i === 0 ? GOLD : color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DonutBreakdown({ data }: { data: Count[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>;
  const palette = [EMERALD, GOLD, "#8a5a2b", "#3b7a8f", "#7c5c9e", "#b05a5a"];
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <ResponsiveContainer width={180} height={180}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 8 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" hide />
          <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12 }} />
          <Bar dataKey="count" radius={4}>
            {data.map((entry, i) => (
              <Cell key={entry.label} fill={palette[i % palette.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ul className="space-y-1 text-sm">
        {data.map((entry, i) => (
          <li key={entry.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: palette[i % palette.length] }} />
            <span className="capitalize">{entry.label}</span>
            <span className="text-muted-foreground">· {entry.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const CHART_INK = INK;
