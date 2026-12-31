import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import villaImage from "@/public/cottage-1.png";
import { getCabins, getRooms } from "@/app/_lib/data-service";

const nightlyPrice = ({ regularPrice, discount }) =>
  regularPrice - Math.round((regularPrice * (discount || 0)) / 100);

const total = (retreats) =>
  retreats.reduce((sum, retreat) => sum + nightlyPrice(retreat), 0);

export default async function StayOptions() {
  let rooms;
  let cabins;
  try {
    [rooms, cabins] = await Promise.all([getRooms(), getCabins()]);
  } catch {
    return null;
  }
  if (!rooms.length || !cabins.length) return null;

  const all = [...rooms, ...cabins];
  const cheapest = all.reduce((a, b) =>
    nightlyPrice(b) < nightlyPrice(a) ? b : a,
  );

  const stays = [
    {
      title: "Full Villa",
      detail: "All 5 bedrooms, just your group",
      guests: "10–12 guests",
      price: total(all),
      image: villaImage,
      href: "/booking/villa",
    },
    {
      title: "Ground Floor",
      detail: "3 rooms with private balconies",
      guests: "6 guests",
      price: total(rooms),
      image: (rooms.find((room) => room !== cheapest) ?? rooms[0]).image,
      href: "/booking/ground",
    },
    {
      title: "First Floor",
      detail: "2 wooden cabins with private balconies",
      guests: "4–6 guests",
      price: total(cabins),
      image: cabins[0].image,
      href: "/booking/first",
    },
    {
      title: "Single Room",
      detail: "Pick any one room or cabin",
      guests: "Up to 3 guests",
      price: nightlyPrice(cheapest),
      from: true,
      image: cheapest.image,
      href: "/retreats",
    },
  ];

  return (
    <section className="relative z-30 bg-primary-950 pt-20 sm:pt-28 pb-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-12 sm:mb-16">
          <h2 className="font-display text-4xl md:text-5xl text-white font-medium mb-5">
            Choose <span className="text-accent-400 italic">Your Stay</span>
          </h2>
          <p className="text-primary-300 text-lg max-w-2xl mx-auto leading-relaxed">
            Take the whole villa, a private floor or just one room.
          </p>
        </div>

        <div className="-mx-4 flex contain-inline-size snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {stays.map((stay) => (
            <Link
              key={stay.title}
              href={stay.href}
              className="group flex w-4/5 shrink-0 snap-start flex-col rounded-3xl sm:w-auto overflow-hidden bg-primary-900 border border-white/10 hover:border-accent-500/40 transition-colors duration-300"
            >
              <div className="relative aspect-[3/2] overflow-hidden">
                <Image
                  src={stay.image}
                  alt={`${stay.title} at The Retreat Cottage`}
                  fill
                  sizes="(max-width: 640px) 80vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="text-xl font-bold text-white">{stay.title}</h3>
                <p className="mt-1 text-primary-300">{stay.detail}</p>
                <p className="mt-1 mb-5 text-primary-300">{stay.guests}</p>
                <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-4">
                  <p className="text-primary-300">
                    {stay.from && "From "}
                    <span className="text-xl font-bold text-accent-400">
                      ₹{stay.price.toLocaleString("en-IN")}
                    </span>{" "}
                    / night
                  </p>
                  <ArrowRight className="h-5 w-5 text-accent-400 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
