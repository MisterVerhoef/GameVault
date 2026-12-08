import type { CatalogueCard } from "@/data/catalogue-card";

type Feature = NonNullable<CatalogueCard["xboxSeriesFeatures"]>[number];

const A11Y_LABELS: Record<Feature, string> = {
  "play-anywhere": "Xbox Play Anywhere, supported",
  "cloud-gaming": "Xbox Cloud Gaming, supported",
};

const TITLE_LABELS: Record<Feature, string> = {
  "play-anywhere": "Xbox Play Anywhere",
  "cloud-gaming": "Xbox Cloud Gaming",
};

function visibleText(feature: Feature): string {
  if (feature === "cloud-gaming") return "Xbox Cloud";
  return "Anywhere";
}

function FeaturePill({ feature }: { feature: Feature }) {
  const visible = visibleText(feature);
  return (
    <span
      className="inline-flex max-w-full items-center gap-1 rounded-full bg-black/85 px-1 py-0.5 text-white shadow-sm ring-1 ring-[#107C10]/50 pointer-events-auto"
      title={TITLE_LABELS[feature]}
      aria-label={A11Y_LABELS[feature]}
      data-testid={feature === "cloud-gaming" ? "xbox-cloud-pill" : "xbox-play-anywhere-pill"}
    >
      <span
        className="inline-flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center rounded-full bg-[#107C10] text-[9px] font-bold leading-none"
        aria-hidden="true"
      >
        ✓
      </span>
      <span className="whitespace-nowrap text-[9px] font-semibold leading-none sm:text-[10px]" aria-hidden="true">
        {visible}
      </span>
    </span>
  );
}

export default function XboxSeriesFeatureBadges({
  features,
  className = "left-1.5 top-1.5",
}: {
  features: readonly Feature[];
  className?: string;
}) {
  if (!features?.length) return null;
  return (
    <span className={`pointer-events-none absolute z-20 flex max-w-[calc(100%-0.75rem)] flex-col items-start gap-0.5 ${className}`}>
      {features.map((feature) => (
        <FeaturePill key={feature} feature={feature} />
      ))}
    </span>
  );
}