import { Star } from "lucide-react";
import {
  FadeUp,
  StaggerGrid,
  ReviewCard,
} from "@/app/_components/about/AboutAnimations";

export default function GoogleReviews({ data }) {
  const { rating, count, url, reviews } = data;

  return (
    <section className="max-w-7xl mx-auto px-4">
      <FadeUp className="text-center mb-16">
        <span className="text-accent-500 font-bold tracking-[0.3em] uppercase text-xs block mb-4">
          Guest Testimonials
        </span>
        <h2 className="text-4xl md:text-5xl text-white font-medium mb-6">
          Cherished <span className="italic">Memories</span>
        </h2>
        <div className="flex items-center justify-center gap-3">
          <div className="flex gap-1">
            {[...Array(5)].map((_, i) => (
              <Star
                key={i}
                className="h-5 w-5 text-accent-400 fill-accent-400"
              />
            ))}
          </div>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-300 font-light underline underline-offset-4 decoration-white/20 hover:text-accent-400 transition-colors"
          >
            {rating.toFixed(1)} on Google · {count} reviews
          </a>
        </div>
      </FadeUp>

      <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {reviews.map((review) => (
          <ReviewCard key={review.id} review={review} />
        ))}
      </StaggerGrid>
    </section>
  );
}
