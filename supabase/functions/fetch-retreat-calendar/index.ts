// Reads a travel-site calendar for the guest website, which cannot always
// reach those sites itself. It only opens calendar addresses on the travel
// sites below and only returns calendars, so it cannot be used to open other
// addresses. It needs no Supabase key (verify_jwt is off in config.toml), so
// it works with both the old and the new API keys.

const ALLOWED_HOSTS = ["goibibo.com", "makemytrip.com"];
const MAX_REDIRECTS = 3;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function isAllowed(url) {
  return (
    url.protocol === "https:" &&
    ALLOWED_HOSTS.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    )
  );
}

function reply(body, status, contentType = "application/json") {
  return new Response(body, {
    status,
    headers: { "Content-Type": contentType, ...corsHeaders },
  });
}

// Follows redirects by hand so each one is checked against the allowed sites
async function fetchCalendar(startUrl) {
  let url = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url, {
      redirect: "manual",
      headers: {
        Accept: "text/calendar, */*;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(7000),
    });

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url);
      if (!isAllowed(url)) throw new Error("Redirected to another site");
      continue;
    }
    if (!response.ok) throw new Error(`Calendar returned ${response.status}`);
    return response.text();
  }
  throw new Error("Too many redirects");
}

export async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  let url;
  try {
    url = new URL((await req.json()).url);
  } catch {
    return reply(JSON.stringify({ error: "No valid URL provided" }), 400);
  }
  if (!isAllowed(url)) {
    return reply(JSON.stringify({ error: "Address not allowed" }), 403);
  }

  try {
    const text = await fetchCalendar(url);
    if (!text.includes("BEGIN:VCALENDAR")) {
      throw new Error("The response is not a calendar");
    }
    return reply(text, 200, "text/calendar");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Calendar fetch failed:", message);
    return reply(JSON.stringify({ error: message }), 502);
  }
}

if (typeof Deno !== "undefined") Deno.serve(handler);
