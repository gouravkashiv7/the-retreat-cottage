const PLACE_ID = "ChIJ8XKSmxCHDzkRbRzTk5mMyBw";

// Rating, review count and latest reviews from the Google Business listing.
// Returns null when the key is missing or Google returns nothing usable.
export async function getGoogleReviews() {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return null;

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
    if (!res.ok) return null;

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
    if (!reviews.length) return null;

    return {
      rating: place.rating,
      count: place.userRatingCount,
      url: place.googleMapsUri,
      reviews,
    };
  } catch {
    return null;
  }
}
