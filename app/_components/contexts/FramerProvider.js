"use client";

import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";

export function FramerProvider({ children }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
