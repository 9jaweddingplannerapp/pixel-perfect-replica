import { Facebook, Globe, Instagram, Music2, Twitter, Youtube } from "lucide-react";
import { cn } from "@/lib/utils";
import { brandTone, type SocialBrandKey } from "@/lib/vendor-verification";
import eloityMark from "@/assets/eloity-mark.jpg";

/** One size for every brand mark, so the logo and the Lucide icons line up at 20px. */
const ICON_SIZE = "h-5 w-5";

/**
 * Eloity's real app icon: the 512×512 asset saved at `src/assets/eloity-mark.jpg` (from the
 * brand's own Play Store listing, the same mark as the supplied logo). It renders at the same
 * CSS size as the Lucide icons in a pill, with a small radius because the artwork carries its
 * own dark tile.
 */
export function EloityMark({ className }: { className?: string }) {
  return (
    <img
      src={eloityMark}
      alt=""
      aria-hidden="true"
      width={512}
      height={512}
      loading="lazy"
      decoding="async"
      className={cn(ICON_SIZE, "shrink-0 rounded-[4px] object-contain", className)}
    />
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
  if (brand === "eloity") return <EloityMark className={cn(ICON_SIZE, className)} />;
  const Icon = ICONS[brand] ?? Globe;
  return <Icon className={cn(ICON_SIZE, "shrink-0", className)} strokeWidth={1.8} />;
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
    "inline-flex max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium leading-tight transition hover:brightness-110",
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
