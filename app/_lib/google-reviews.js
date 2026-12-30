const PLACE_ID = "ChIJ8XKSmxCHDzkRbRzTk5mMyBw";

// Copied by hand from the Google Business listing on 30 Dec 2026.
// Shown until GOOGLE_PLACES_API_KEY is set, or when Google can't be reached.
const FALLBACK = {
  rating: 5,
  count: 91,
  url: "https://www.google.com/maps/place/?q=place_id:" + PLACE_ID,
  reviews: [
    {
      id: "kabir-de-mello",
      author: "Kabir De Mello",
      rating: 5,
      text: "Beautiful place with an amazing view. The host is friendly and welcoming, and happy to help with anything. The food is readily available, freshly cooked, and delicious. Rooms are clean and modern with all amenities. Highly recommended for families and groups.",
      date: "2026",
    },
    {
      id: "saurabh-roy",
      author: "Saurabh Roy",
      rating: 5,
      text: "We had a three day stay and the host, Balvinderji was extremely courteous and has maintained the property very nicely. The room was clean, spacious and the location of the property was top-notch.",
      date: "2026",
    },
    {
      id: "nishtha-khare",
      author: "Nishtha Khare",
      rating: 5,
      text: "Had a very pleasant experience. Rooms are very neat and clean. Food is very tasty. They prepare fresh food when you place order. Peaceful stay",
      date: "2026",
    },
  ],
};

// Rating, review count and latest reviews from the Google Business listing.
export async function getGoogleReviews() {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return FALLBACK;

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${PLACE_ID}`,
      {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "rating,userRatingCount,googleMapsUri,reviews",
        },
        next: { revalidate: 86400 },
      },
    );
    if (!res.ok) return FALLBACK;

    const place = await res.json();
    const reviews = (place.reviews ?? [])
      .filter((review) => review.rating >= 4 && review.text?.text)
      .slice(0, 3)
      .map((review) => ({
        id: review.name,
        author: review.authorAttribution?.displayName,
        rating: review.rating,
        text: review.text.text,
        date: review.relativePublishTimeDescription,
      }));
    if (!reviews.length) return FALLBACK;

    return {
      rating: place.rating,
      count: place.userRatingCount,
      url: place.googleMapsUri,
      reviews,
    };
  } catch {
    return FALLBACK;
  }
}
