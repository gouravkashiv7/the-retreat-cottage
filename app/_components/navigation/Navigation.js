"use client";

import DesktopNavigation from "./DesktopNavigation";
import MobileNavigation from "./MobileNavigation";
import Link from "next/link";

export default function Navigation({ session, isOpen, onToggle, onClose }) {
  return (
    <nav className="flex items-center gap-3 lg:gap-6">
      {/* Desktop View */}
      <DesktopNavigation session={session} />

      {/* Mobile View - Cinematic Drawer & Controlled Button */}
      <MobileNavigation
        session={session}
        isOpen={isOpen}
        onToggle={onToggle}
        onClose={onClose}
      />

      <Link
        href="/retreats"
        className="order-first md:max-lg:hidden md:order-last inline-flex h-11 items-center rounded-xl bg-accent-500 px-5 font-bold text-primary-950 transition-colors hover:bg-accent-400"
      >
        Book
      </Link>
    </nav>
  );
}
