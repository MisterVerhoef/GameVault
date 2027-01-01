import type { MetadataRoute } from "next";

import { staticGamePageIds } from "@/data/static-game-pages";
import { buildRobotsRules } from "@/lib/robots-rules";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return buildRobotsRules(staticGamePageIds());
}
