"use client";
import { usePathname } from "next/navigation";
import SignInButton from "./SignInButton";

function LoginMessage() {
  const pathname = usePathname();

  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-5 bg-primary-800 px-6 py-12 text-center">
      <p className="text-xl text-primary-100">
        Sign in to reserve.
        <br />
        <span className="text-base text-primary-300">
          No payment now, pay on arrival.
        </span>
      </p>
      <div className="w-full max-w-xs">
        <SignInButton callbackUrl={pathname} />
      </div>
      <a
        href="https://wa.me/919906039157?text=Hi%2C%20I%20would%20like%20to%20book%20a%20stay%20at%20The%20Retreat%20Cottage"
        target="_blank"
        rel="noopener noreferrer"
        className="underline text-accent-500 hover:text-accent-400 transition-colors"
      >
        Or book on WhatsApp
      </a>
    </div>
  );
}

export default LoginMessage;
