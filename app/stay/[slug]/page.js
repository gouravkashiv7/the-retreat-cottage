import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, MessageCircle } from "lucide-react";
import BookingLayout from "@/app/_components/booking/BookingLayout";
import { getLandingPage, landingPages } from "@/app/_lib/landing-pages";

export const dynamicParams = false;

export function generateStaticParams() {
  return landingPages.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const page = getLandingPage(slug);
  if (!page) return {};

  return {
    title: page.title,
    description: page.description,
    alternates: {
      canonical: `/stay/${slug}`,
    },
    openGraph: {
      title: `${page.title} | The Retreat Cottage`,
      description: page.description,
      url: `/stay/${slug}`,
      images: ["/opengraph-image.jpg"],
    },
  };
}

export default async function StayLandingPage({ params }) {
  const { slug } = await params;
  const page = getLandingPage(slug);
  if (!page) notFound();

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  const otherPages = landingPages.filter((other) => other.slug !== slug);

  return (
    <BookingLayout>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <article className="max-w-4xl mx-auto py-12 sm:py-20 space-y-16">
        <header className="text-center space-y-6">
          <p className="inline-block px-4 py-2 bg-accent-500/10 border border-accent-500/20 rounded-full text-accent-400 text-xs font-black uppercase tracking-widest">
            {page.eyebrow}
          </p>
          <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight">
            {page.heading}
          </h1>
          <div className="space-y-4 text-primary-200 text-lg leading-relaxed max-w-3xl mx-auto">
            {page.intro.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link
              href={page.cta.href}
              className="inline-flex items-center gap-3 bg-accent-500 hover:bg-accent-400 text-primary-900 px-8 py-4 rounded-xl font-bold transition-colors"
            >
              {page.cta.label}
              <ArrowRight className="h-5 w-5" />
            </Link>
            <a
              href="https://wa.me/919906039157?text=Hi%2C%20I%20would%20like%20to%20book%20a%20stay%20at%20The%20Retreat%20Cottage"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-3 border border-white/15 hover:border-accent-400 text-white px-8 py-4 rounded-xl font-bold transition-colors"
            >
              <MessageCircle className="h-5 w-5" />
              Ask on WhatsApp
            </a>
          </div>
        </header>

        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8">
            What you get
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {page.highlights.map((highlight) => (
              <div
                key={highlight.title}
                className="p-6 rounded-2xl bg-white/5 border border-white/10"
              >
                <h3 className="text-lg font-bold text-accent-400 mb-2">
                  {highlight.title}
                </h3>
                <p className="text-primary-200 leading-relaxed">
                  {highlight.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8">
            Good to know
          </h2>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {page.faqs.map((faq) => (
              <div key={faq.question} className="py-6">
                <h3 className="text-lg font-medium text-white mb-2">
                  {faq.question}
                </h3>
                <p className="text-primary-200 leading-relaxed">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            More ways to stay
          </h2>
          <ul className="flex flex-wrap gap-3">
            {otherPages.map((other) => (
              <li key={other.slug}>
                <Link
                  href={`/stay/${other.slug}`}
                  className="inline-block px-5 py-2.5 rounded-full bg-white/5 border border-white/10 hover:border-accent-400 text-primary-200 hover:text-accent-400 text-sm transition-colors"
                >
                  {other.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/guides"
                className="inline-block px-5 py-2.5 rounded-full bg-white/5 border border-white/10 hover:border-accent-400 text-primary-200 hover:text-accent-400 text-sm transition-colors"
              >
                Local guides
              </Link>
            </li>
          </ul>
        </section>
      </article>
    </BookingLayout>
  );
}
