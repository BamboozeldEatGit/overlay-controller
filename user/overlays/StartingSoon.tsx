"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import type { AnimationPhase } from "@/user/overlays/registry";

interface StartingSoonProps {
  phase?: AnimationPhase;
}

const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 900 };
const boldFont = { fontFamily: "'Helvetica Neue LT Pro BdEx'", fontWeight: 700 };
const romanFont = { fontFamily: "'Helvetica Neue LT Pro'", fontWeight: 400 };

export default function StartingSoon({ phase = "entered" }: StartingSoonProps) {
  const reduceMotion = useReducedMotion();
  const entering = phase === "entering";
  const leaving = phase === "leaving";

  const page = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { duration: 0.55, ease: "easeOut" } },
    leave: { opacity: 0, transition: { duration: 0.35, ease: "easeIn" } },
  } as const;

  const title = {
    hidden: { opacity: 0, y: 20, filter: "blur(10px)" },
    show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } },
    leave: { opacity: 0, y: -14, filter: "blur(6px)", transition: { duration: 0.32, ease: "easeIn" } },
  } as const;

  const logo = {
    hidden: { opacity: 0, scale: 0.92, y: 36, rotate: -1.5 },
    show: {
      opacity: 1,
      scale: 1,
      y: 0,
      rotate: 0,
      transition: {
        duration: 1.1,
        delay: 0.12,
        ease: [0.2, 0.9, 0.2, 1],
      },
    },
    leave: { opacity: 0, scale: 0.985, y: 18, transition: { duration: 0.3, ease: "easeIn" } },
  } as const;

  const sponsor = {
    hidden: { opacity: 0, y: 18, filter: "blur(8px)" },
    show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.75, delay: 0.3, ease: [0.22, 1, 0.36, 1] } },
    leave: { opacity: 0, y: 12, filter: "blur(4px)", transition: { duration: 0.28, ease: "easeIn" } },
  } as const;

  const state = leaving ? "leave" : entering ? "hidden" : "show";

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.025) 22%, rgba(0,0,0,0) 50%), linear-gradient(180deg, #090909 0%, #000 100%)",
      }}
      variants={page}
      initial={entering ? "hidden" : "show"}
      animate={state}
    >
      <div className="absolute inset-0 opacity-[0.11] mix-blend-screen pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage: "radial-gradient(circle at center, black 30%, transparent 80%)",
          WebkitMaskImage: "radial-gradient(circle at center, black 30%, transparent 80%)",
        }}
      />

      <motion.div
        className="absolute inset-0"
        variants={page}
        initial={entering ? "hidden" : "show"}
        animate={state}
      >
        <motion.div
          variants={title}
          initial={entering ? "hidden" : "show"}
          animate={state}
          className="absolute left-1/2"
          style={{
            top: "clamp(42px, 6vw, 98px)",
            transform: "translateX(-50%)",
          }}
        >
          <div
            className="uppercase tracking-[0.18em] text-white/90 text-center"
            style={{ fontSize: "clamp(32px, 4.5vw, 72px)", ...heavyFont, lineHeight: 0.92 }}
          >
            Starting Soon
          </div>
        </motion.div>

        <motion.div
          variants={logo}
          initial={entering ? "hidden" : "show"}
          animate={state}
          className="absolute left-1/2 top-1/2"
          style={{
            width: "min(52vw, 1003px)",
            height: "auto",
            transform: "translate(-50%, -43%)",
          }}
        >
          <motion.div
            animate={
              reduceMotion
                ? undefined
                : { y: [0, -10, 0], rotate: [-0.4, 0.4, -0.4] }
            }
            transition={
              reduceMotion
                ? undefined
                : { duration: 6, repeat: Infinity, ease: "easeInOut" }
            }
          >
            <Image
              src="/user/1v1%20logo%20bigNAMETAG.png"
              alt="1v1 logo"
              width={1003}
              height={1082}
              priority
              style={{ width: "100%", height: "auto", display: "block", filter: "drop-shadow(0 18px 34px rgba(0,0,0,0.45))" }}
            />
          </motion.div>
        </motion.div>

        <motion.div
          variants={sponsor}
          initial={entering ? "hidden" : "show"}
          animate={state}
          className="absolute left-1/2"
          style={{
            bottom: "clamp(42px, 6vw, 92px)",
            transform: "translateX(-50%)",
          }}
        >
          <div className="flex flex-col items-center">
            <div
              className="w-[min(42vw,818px)] h-px bg-white/65"
              style={{
                boxShadow: "0 0 18px rgba(255,255,255,0.22)",
              }}
            />

            <div className="mt-5 flex items-center gap-8">
              <div className="uppercase text-white/70 tracking-[0.35em]" style={{ fontSize: "clamp(10px, 1.2vw, 18px)", ...romanFont }}>
                Sponsored By
              </div>
              <div className="flex items-center gap-8">
                <Image
                  src="/user/1v1%20logo%203.png"
                  alt="Sponsor mark"
                  width={512}
                  height={512}
                  style={{ height: "clamp(30px, 3.4vw, 48px)", width: "auto", display: "block" }}
                />
                <div
                  className="uppercase text-white/60 tracking-[0.4em]"
                  style={{ fontSize: "clamp(9px, 1vw, 14px)", ...boldFont }}
                >
                  1v1 Final
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>

      <style
        dangerouslySetInnerHTML={{
          __html:
            "@media (prefers-reduced-motion: reduce){.starting-soon-reduced *{animation:none !important; transition:none !important;}}",
        }}
      />
    </motion.div>
  );
}
