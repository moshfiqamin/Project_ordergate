"use client";
// =============================================================================
// Interactive hero for the login screen: a real sewing-line photograph that tilts and
// parallax-shifts with the pointer, with a soft spotlight that follows the cursor.
//   * pointer position lives in motion values (NOT React state) so nothing re-renders
//     per mouse move - the transform is updated directly on the GPU layer.
//   * respects prefers-reduced-motion: the image simply stays still.
// =============================================================================
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, useMotionTemplate } from "motion/react";

export default function LoginStage() {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5); // pointer position as 0..1 across the stage
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 90, damping: 18 }); // smoothed so movement feels weighted
  const sy = useSpring(py, { stiffness: 90, damping: 18 });

  const rotateY = useTransform(sx, [0, 1], [-4, 4]);
  const rotateX = useTransform(sy, [0, 1], [3, -3]);
  const shiftX = useTransform(sx, [0, 1], ["-1.6%", "1.6%"]);
  const shiftY = useTransform(sy, [0, 1], ["-1.2%", "1.2%"]);
  const spotX = useTransform(sx, (v) => `${v * 100}%`);
  const spotY = useTransform(sy, (v) => `${v * 100}%`);
  const spotlight = useMotionTemplate`radial-gradient(420px circle at ${spotX} ${spotY}, rgba(255,255,255,0.16), transparent 62%)`;

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  }
  function onLeave() {
    px.set(0.5);
    py.set(0.5);
  }

  return (
    <div className="login-stage" onPointerMove={onMove} onPointerLeave={onLeave}>
      <motion.div
        style={reduce ? undefined : { rotateX, rotateY, x: shiftX, y: shiftY }}
        className="absolute inset-0"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/line-machines.jpg" alt="Row of industrial sewing machines on a garment factory line" />
      </motion.div>
      <div className="login-stage-shade" />
      {!reduce && <motion.div className="absolute inset-0 pointer-events-none" style={{ background: spotlight }} />}
      <div className="login-stage-copy">
        <h2 style={{ font: "650 34px/38px var(--f)", letterSpacing: "-0.03em", margin: 0 }}>
          Know before you commit the line.
        </h2>
        <p style={{ font: "400 15px/22px var(--f)", margin: 0, color: "rgba(255,255,255,.78)" }}>
          Enquiry, style engineering and capacity in one place, so a buyer gets a defensible yes or no.
        </p>
      </div>
    </div>
  );
}
