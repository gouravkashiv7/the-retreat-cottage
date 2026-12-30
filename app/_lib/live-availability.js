import { getAllBookedDates, getBookedDatesById } from "./dates";
import { supabaseAdmin } from "./supabase";

/**
 * Parses iCal text data into confirmed booking event objects.
 */
function parseIcalData(icalText, property) {
  const events = [];
  const veventRegex = /BEGIN:VEVENT[\s\S]*?END:VEVENT/g;
  const todayStr = new Date().toISOString().split("T")[0];
  let match;

  while ((match = veventRegex.exec(icalText)) !== null) {
    const eventContent = match[0];

    // Supports DTSTART;VALUE=DATE:20260303, DTSTART:20260303T120000Z and
    // DTSTART;TZID=Asia/Kolkata:20260303T140000
    const startMatch = eventContent.match(
      /DTSTART[^:\r\n]*:\s*(\d{4})(\d{2})(\d{2})/,
    );
    const endMatch = eventContent.match(
      /DTEND[^:\r\n]*:\s*(\d{4})(\d{2})(\d{2})/,
    );
    const summaryMatch = eventContent.match(/SUMMARY:(.*)/i);

    if (startMatch) {
      const formattedStart = `${startMatch[1]}-${startMatch[2]}-${startMatch[3]}`;
      const formattedEnd = endMatch
        ? `${endMatch[1]}-${endMatch[2]}-${endMatch[3]}`
        : formattedStart;

      // Identify source based on summary (Goibibo/MMT vs general external)
      const summary = summaryMatch ? summaryMatch[1].toLowerCase() : "";
      let source = "external_ota";
      if (
        summary.includes("ingoibibo") ||
        summary.includes("mmt") ||
        summary.includes("makemytrip")
      ) {
        source = "goibibo";
      }

      // Skip past events — guests can't book dates that have already passed
      if (formattedEnd >= todayStr) {
        events.push({
          bookingId: `external-${property.type}-${property.id}-${formattedStart}-${Math.random().toString(36).substr(2, 5)}`,
          retreatId: property.id,
          type: property.type,
          startDate: formattedStart,
          endDate: formattedEnd,
          status: "confirmed",
          guestId: null,
          source: source,
          isExternal: true, // Tag as external
        });
      }
    }
  }

  return events;
}

/**
 * Fetches a single external iCal URL via the Supabase proxy Edge Function.
 * Returns no bookings if it fails, so the date pickers still load.
 */
async function fetchProxiedIcal(property) {
  try {
    // Don't fully cache, OTAs update often
    return await loadExternalBookings(property, { next: { revalidate: 300 } });
  } catch (err) {
    console.error(
      `[fetchProxiedIcal] Error fetching ${property.type} #${property.id}:`,
      err,
    );
    return [];
  }
}

/**
 * Reads the latest external bookings for one property. Throws if the calendar
 * cannot be read, so the caller never mistakes a failure for free dates.
 */
export async function getFreshExternalBookings(property) {
  if (!property.icalUrl) return [];
  return loadExternalBookings(property, { cache: "no-store" });
}

async function loadExternalBookings(property, cacheOptions) {
  const proxyUrl =
    "https://kckngulhvwryekywvutn.supabase.co/functions/v1/fetch-retreat-calendar";

  const response = await fetch(proxyUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.SUPABASE_KEY || "",
      Authorization: `Bearer ${process.env.SUPABASE_KEY || ""}`,
    },
    body: JSON.stringify({ url: property.icalUrl }),
    signal: AbortSignal.timeout(8000),
    ...cacheOptions,
  });
  if (!response.ok) throw new Error(`Proxy returned ${response.status}`);

  // The proxy returns raw text, or JSON holding the text or an error
  let icalText = await response.text();
  try {
    icalText = JSON.parse(icalText).text || icalText;
  } catch {
    // Not JSON, so it is already the calendar text
  }

  if (icalText.startsWith("data:text/calendar;base64,")) {
    icalText = Buffer.from(icalText.split(",")[1], "base64").toString("utf8");
  }
  if (!icalText.includes("BEGIN:VCALENDAR")) {
    throw new Error("The response is not a calendar");
  }

  return parseIcalData(icalText, property);
}

/**
 * Fetches all external OTA bookings dynamically via proxy to avoid CORS/IP blocks.
 * Runs on the Next.js server.
 */
export async function getLiveExternalBookings() {
  try {
    // Get all rooms and cabins that have iCal URLs configured
    const [roomsRes, cabinsRes] = await Promise.all([
      supabaseAdmin
        .from("rooms")
        .select("id, name, icalUrl")
        .not("icalUrl", "is", null),
      supabaseAdmin
        .from("cabins")
        .select("id, name, icalUrl")
        .not("icalUrl", "is", null),
    ]);

    const propertiesToFetch = [];

    if (roomsRes.data) {
      roomsRes.data.forEach((r) => {
        if (r.icalUrl) {
          propertiesToFetch.push({
            id: r.id,
            name: r.name,
            type: "room",
            icalUrl: r.icalUrl,
          });
        }
      });
    }
    if (cabinsRes.data) {
      cabinsRes.data.forEach((c) => {
        if (c.icalUrl) {
          propertiesToFetch.push({
            id: c.id,
            name: c.name,
            type: "cabin",
            icalUrl: c.icalUrl,
          });
        }
      });
    }

    // Fetch all iCal feeds concurrently using the proxy
    const results = await Promise.all(
      propertiesToFetch.map((property) => fetchProxiedIcal(property)),
    );

    // Flatten all array results into one massive bookings array
    const allExternalBookings = results.flat();

    return allExternalBookings;
  } catch (err) {
    console.error("Error in getLiveExternalBookings:", err);
    return [];
  }
}

/**
 * Gets all booked dates by merging internal Supabase bookings
 * with live external OTA blocks fetched via the proxy.
 */
export async function getUnifiedBookedDates() {
  const [internalBookings, externalBookings] = await Promise.all([
    getAllBookedDates(),
    getLiveExternalBookings(),
  ]);

  return [...internalBookings, ...externalBookings];
}

/**
 * Gets booked dates for a single property by merging internal and external feeds.
 */
export async function getUnifiedBookedDatesById(id, type) {
  try {
    // 1. Fetch internal bookings
    const internalPromise = getBookedDatesById(id, type);

    // 2. Lookup this property to get its iCal URL
    const table = type === "room" ? "rooms" : "cabins";
    const propertyRes = await supabaseAdmin
      .from(table)
      .select("id, name, icalUrl")
      .eq("id", id)
      .single();

    let externalPromise = Promise.resolve([]);
    if (propertyRes.data?.icalUrl) {
      externalPromise = fetchProxiedIcal({
        id: propertyRes.data.id,
        name: propertyRes.data.name,
        type: type,
        icalUrl: propertyRes.data.icalUrl,
      });
    }

    const [internal, external] = await Promise.all([
      internalPromise,
      externalPromise,
    ]);

    // Format external bookings to match internal structure if needed
    // (Though parseIcalData already formats them)
    return [...internal, ...external];
  } catch (err) {
    console.error(
      `Error in getUnifiedBookedDatesById for ${type} #${id}:`,
      err,
    );
    // Fallback to just internal if anything fails
    return getBookedDatesById(id, type);
  }
}
