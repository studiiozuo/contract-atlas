"use client";
// Page transition: each workforce route fades and rises in over 260 ms (instant with reduced motion).
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export default function WorkforceTemplate({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
