export type FeaturedBadge = {
  name: string;
  href: string;
  imgSrc?: string;
  width?: number;
  height?: number;
  alt?: string;
};

/**
 * Directory badge strip. Add a new listing here to show it in the footer.
 *
 * Image badges use each directory's published embed (image URL + followed href).
 * When a directory only issues a listing-specific href after submit, the href
 * is the directory homepage until PlankMarket has a listing URL.
 * Directories with no public badge image are plain text links.
 */
export const featuredBadges: FeaturedBadge[] = [
  {
    name: "Fazier",
    href: "https://fazier.com",
    imgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light",
    width: 182,
    height: 43,
    alt: "Featured on Fazier",
  },
  {
    // Startup Fame's official embed uses /s/{slug} after listing.
    name: "Startup Fame",
    href: "https://startupfa.me",
    imgSrc: "https://startupfa.me/badges/featured-badge-small.webp",
    width: 655,
    height: 105,
    alt: "Featured on Startup Fame",
  },
  {
    // Findly.tools official embed uses the listing slug after submit.
    name: "Findly.tools",
    href: "https://findly.tools",
    imgSrc: "https://findly.tools/badges/findly-tools-badge-light.svg",
    width: 139,
    height: 44,
    alt: "Featured on Findly.tools",
  },
  {
    // Neeed official embed uses /products/{slug} after listing.
    name: "Neeed",
    href: "https://neeed.directory",
    imgSrc: "https://neeed.directory/badges/neeed-badge-light.svg",
    width: 139,
    height: 44,
    alt: "Featured on Neeed",
  },
  {
    // ScrollLaunch product badges are per-slug; generic badge until listed.
    name: "ScrollLaunch",
    href: "https://www.scrolllaunch.com",
    imgSrc: "https://www.scrolllaunch.com/api/badge/scrolllaunch",
    width: 188,
    height: 48,
    alt: "Featured on ScrollLaunch",
  },
  {
    name: "Twelve Tools",
    href: "https://twelve.tools",
    imgSrc: "https://twelve.tools/badge0-light.svg",
    width: 200,
    height: 54,
    alt: "Featured on Twelve Tools",
  },
  {
    name: "Uno Directory",
    href: "https://uno.directory",
    imgSrc: "https://uno.directory/uno-directory.svg",
    width: 146,
    height: 44,
    alt: "Listed on Uno Directory",
  },
  {
    // CodeHype official embed uses /badges/{slug}.svg after listing.
    name: "CodeHype",
    href: "https://www.codehype.ai",
    imgSrc: "https://www.codehype.ai/badges/codehype.svg?variant=find-us&v=20",
    width: 180,
    height: 65,
    alt: "Featured on CodeHype",
  },
  {
    // StartupTrusted issues badge variants only after sign-in/submit.
    name: "StartupTrusted",
    href: "https://startuptrusted.com",
  },
  {
    name: "SumoDir",
    href: "https://sumodir.com",
    imgSrc: "https://sumodir.com/badge.png",
    width: 834,
    height: 226,
    alt: "Featured on SumoDir",
  },
  {
    name: "DodoDirectory",
    href: "https://dododirectory.com",
    imgSrc: "https://dododirectory.com/badge-light.png",
    width: 834,
    height: 226,
    alt: "Featured on DodoDirectory",
  },
  {
    name: "SaaSBison",
    href: "https://saasbison.com",
    imgSrc: "https://saasbison.com/badge.png",
    width: 834,
    height: 226,
    alt: "Featured on SaaSBison",
  },
  {
    name: "SaaSGrow",
    href: "https://saasgrow.app?ref=www.plankmarket.com",
    imgSrc: "https://saasgrow.app/api/badge?type=featured&style=light",
    width: 240,
    height: 54,
    alt: "Featured on SaaSGrow",
  },
  {
    name: "SaaS Cubes",
    href: "https://saascubes.com",
    imgSrc: "https://saascubes.com/images/badges/badge-light.png",
    width: 350,
    height: 108,
    alt: "Listed on SaaS Cubes",
  },
  {
    // ToolRain official embed uses /item/{slug} after listing.
    name: "ToolRain",
    href: "https://toolrain.com",
    imgSrc: "https://toolrain.com/badges/badge-listed-light.svg",
    width: 150,
    height: 44,
    alt: "Listed on ToolRain",
  },
  {
    // IndieTools official embed uses the listing URL after submit.
    name: "IndieTools",
    href: "https://www.indietools.app",
    imgSrc: "https://www.indietools.app/badges/listed-on-indietools-light.png",
    width: 470,
    height: 150,
    alt: "Listed on IndieTools",
  },
  {
    name: "Mydentify",
    href: "https://mydentify.com/",
    imgSrc: "https://mydentify.com/badges/listed-on-mydentify.svg",
    width: 176,
    height: 32,
    alt: "Listed on Mydentify",
  },
  {
    // MegaLaunch official free badge should link to the product page after listing.
    name: "MegaLaunch",
    href: "https://megalaun.ch",
    imgSrc: "https://megalaun.ch/badges/featured/asset",
    width: 280,
    height: 72,
    alt: "Featured on MegaLaunch",
  },
  {
    // ShipOrSleep accepts a visible link or badge; no public badge image found.
    name: "ShipOrSleep",
    href: "https://shiporsleep.com",
  },
  {
    // AlterBase official embed uses the listing page after submit.
    name: "AlterBase",
    href: "https://alterbase.co",
    imgSrc: "https://alterbase.co/badge/alterbase-v1-light.svg",
    width: 200,
    height: 50,
    alt: "Listed on AlterBase",
  },
  {
    // Turbo0 official embed uses /item/{slug} after listing.
    name: "Turbo0",
    href: "https://turbo0.com",
    imgSrc: "https://img.turbo0.com/badge-listed-light.svg",
    width: 482,
    height: 161,
    alt: "Listed on Turbo0",
  },
  {
    name: "Brick Launch",
    href: "https://bricklaun.ch",
    imgSrc: "https://bricklaun.ch/badge/brick-launch-badge-a-light.svg",
    width: 176,
    height: 54,
    alt: "Featured on Brick Launch",
  },
  {
    // CloutStack official embed uses /tool/{slug} after listing.
    name: "CloutStack",
    href: "https://cloutstack.net",
    imgSrc: "https://cloutstack.net/badge/badge.png",
    width: 150,
    height: 54,
    alt: "Featured on CloutStack",
  },
  {
    // Mozolist badge is issued on the listing Verify step; generic badge until then.
    name: "Mozolist",
    href: "https://mozolist.com",
    imgSrc: "https://mozolist.com/badge?theme=light",
    width: 153,
    height: 54,
    alt: "Featured on Mozolist",
  },
  {
    name: "IndieTool",
    href: "https://www.indietool.io",
    imgSrc: "https://www.indietool.io/badge.svg",
    width: 236,
    height: 54,
    alt: "Featured on IndieTool",
  },
  {
    name: "Smol Launch",
    href: "https://smollaunch.com",
    imgSrc: "https://smollaunch.com/badges/featured.svg",
    width: 250,
    height: 60,
    alt: "Featured on Smol Launch",
  },
  {
    // SaaSCity official kit uses /live/{slug} after listing.
    name: "SaaSCity",
    href: "https://saascity.io",
    imgSrc: "https://saascity.io/badges/featured-light.svg",
    width: 210,
    height: 80,
    alt: "Launched on SaaSCity",
  },
  {
    name: "CurlShip",
    href: "https://curlship.com/l/22430",
    imgSrc: "https://curlship.com/badge.svg",
    width: 120,
    height: 20,
    alt: "Listed on CurlShip",
  },
];

export const featuredBadgeImageHosts = [
  ...new Set(
    featuredBadges.flatMap((badge) =>
      badge.imgSrc ? [new URL(badge.imgSrc).origin] : [],
    ),
  ),
];
