import { useId } from "react";
import { Facebook, Globe, Instagram, Music2, Twitter, Youtube } from "lucide-react";
import { cn } from "@/lib/utils";
import { brandTone, type SocialBrandKey } from "@/lib/vendor-verification";

/**
 * Eloity's mark, drawn to sit beside Lucide's 24px stroke icons: a chat bubble with circuit
 * traces and two nodes, in the magenta → violet → sky gradient of the brand. It is a
 * hand-drawn approximation for the UI, not the official asset file; replacing this component
 * with the supplied logo is the only change needed if the real SVG arrives.
 */
export function EloityMark({ className }: { className?: string }) {
  const rawId = useId();
  const id = `eloity-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
          <stop stopColor="#d946ef" />
          <stop offset="0.55" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#0ea5e9" />
        </linearGradient>
      </defs>
      <path
        d="M7.2 3.5h9.6A4.2 4.2 0 0 1 21 7.7v8.6a4.2 4.2 0 0 1-4.2 4.2H9.4L4.6 22.4l.9-4.9V7.7A4.2 4.2 0 0 1 7.2 3.5Z"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M8 10.2h5.4a2 2 0 0 1 2 2v.6a2 2 0 0 1-2 2H9"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M8.4 15.4h4.2" stroke={`url(#${id})`} strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="16.4" cy="8.6" r="1.5" stroke={`url(#${id})`} strokeWidth="1.6" />
      <circle cx="7.2" cy="13" r="1.5" stroke={`url(#${id})`} strokeWidth="1.6" />
    </svg>
  );
}

const ICONS = {
  instagram: Instagram,
  tiktok: Music2,
  facebook: Facebook,
  x: Twitter,
  youtube: Youtube,
  website: Globe,
} as const;

export function BrandIcon({ brand, className }: { brand: SocialBrandKey; className?: string }) {
  if (brand === "eloity") return <EloityMark className={cn("h-3.5 w-3.5", className)} />;
  const Icon = ICONS[brand] ?? Globe;
  return <Icon className={cn("h-3.5 w-3.5", className)} />;
}

/**
 * A branded social link. `href` is optional so the admin desk can preview the same pill
 * without a link.
 */
export function BrandPill({
  network,
  label,
  href,
  className,
}: {
  network: SocialBrandKey;
  label: string;
  href?: string;
  className?: string;
}) {
  const classes = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:brightness-110",
    brandTone(network),
    className,
  );
  const content = (
    <>
      <BrandIcon brand={network} />
      <span className="truncate">{label}</span>
    </>
  );
  if (!href) return <span className={classes}>{content}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={classes} title={label}>
      {content}
    </a>
  );
}
