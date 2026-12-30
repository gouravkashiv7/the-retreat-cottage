import HomeClient from "./_components/HomeClient";
import GoogleReviews from "./_components/GoogleReviews";
import { getGoogleReviews } from "./_lib/google-reviews";

export const metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function Home() {
  const reviews = await getGoogleReviews();

  return (
    <HomeClient reviews={reviews && <GoogleReviews data={reviews} />} />
  );
}
