"use client";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

function WhatsAppButton() {
  const pathname = usePathname();
  if (pathname.startsWith("/account")) return null;

  return (
    <a
      href="https://wa.me/919906039157?text=Hi%2C%20I%20would%20like%20to%20book%20a%20stay%20at%20The%20Retreat%20Cottage"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xl shadow-black/40 transition-transform hover:scale-110 active:scale-95"
    >
      <MessageCircle className="h-7 w-7" />
    </a>
  );
}

export default WhatsAppButton;
