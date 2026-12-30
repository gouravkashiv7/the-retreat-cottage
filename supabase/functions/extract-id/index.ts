const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Guests' ID photos come here from the guest website's server, which sends
// the project's service key. The public key is not enough, because anyone can
// read it and run up the AI bill.
async function isOurServer(req: Request): Promise<boolean> {
  const key = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  if (!key) return false;
  if (key === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;

  // Any other key counts only if the project accepts it for admin work
  const res = await fetch(
    `${Deno.env.get("SUPABASE_URL")}/auth/v1/admin/users?per_page=1`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  return res.ok;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (!(await isOurServer(req))) {
    return new Response(JSON.stringify({ error: "Not authorized" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 403,
    });
  }

  try {
    const body = await req.json();
    // Handle both single 'image' (string) and 'images' (array of strings)
    const images = body.images || (body.image ? [body.image] : []);

    if (images.length === 0) {
      throw new Error("No image data received.");
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");

    // Prepare image parts for Gemini
    const imageParts = images.map((img: string) => {
      const base64Data = img.includes(",") ? img.split(",")[1] : img;
      return { inline_data: { mime_type: "image/jpeg", data: base64Data } };
    });

    const prompt = `Extract info from these ID image(s). Return ONLY JSON:
    {
      "fullName": "string",
      "idNumber": "string",
      "address": "string"
    }
    Include only the full name, the specific ID/Passport number, and the permanent address. 
    If information is spread across images (e.g. name on front, address on back), combine them into one response.
    If unknown, use null. No backticks.`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              ...imageParts // Spread all images into the parts array
            ],
          },
        ],
        generationConfig: { response_mime_type: "application/json" },
      }),
    });

    if (!geminiResponse.ok) throw new Error(`AI Service Error: ${geminiResponse.status}`);

    const result = await geminiResponse.json();
    const extractedText = result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

    return new Response(extractedText, {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
