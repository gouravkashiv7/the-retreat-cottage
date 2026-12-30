import { getCabins, getRooms } from "@/app/_lib/data-service";
import { landingPages } from "@/app/_lib/landing-pages";

export default async function sitemap() {
  const baseUrl = "https://www.retreatcottage.in";

  // Static routes (Removed /login to resolve robots.txt conflict)
  const staticRoutes = [
    "",
    "/about",
    "/retreats",
    "/guides",
    "/terms",
    "/privacy",
    "/refund-policy",
    "/feedback",
    "/host",
    "/booking/villa",
    "/booking/ground",
    "/booking/first",
    ...landingPages.map((page) => `/stay/${page.slug}`),
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "/guides" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.8,
  }));

  // Dynamic routes for retreats and guides
  try {
    const [cabins, rooms] = await Promise.all([getCabins(), getRooms()]);

    const cabinRoutes = cabins.map((cabin) => ({
      url: `${baseUrl}/retreats/cabin/${cabin.id}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.6,
    }));

    const roomRoutes = rooms.map((room) => ({
      url: `${baseUrl}/retreats/room/${room.id}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.6,
    }));

    // Specific Guides
    const guideRoutes = [
      "/guides/kasauli",
      "/guides/solan",
    ].map((route) => ({
      url: `${baseUrl}${route}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    return [
      ...staticRoutes,
      ...cabinRoutes,
      ...roomRoutes,
      ...guideRoutes,
    ];
  } catch (error) {
    console.error("Sitemap generation error:", error);
    return staticRoutes;
  }
}
