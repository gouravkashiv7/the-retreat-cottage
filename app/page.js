import { Suspense } from "react";
import HomeClient from "./_components/HomeClient";
import StayOptions from "./_components/StayOptions";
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
    <HomeClient
      rating={reviews}
      stays={
        <Suspense fallback={<div className="min-h-[600px]" />}>
          <StayOptions />
        </Suspense>
      }
      reviews={reviews && <GoogleReviews data={reviews} />}
    />
  );
}
