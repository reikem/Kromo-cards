import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface FrostOverlayProps {
  active: boolean;
  compact?: boolean;
}

const FROST_MOTES = [
  { id: 1, x: 14, y: 20, size: 3, delay: 0 },
  { id: 2, x: 84, y: 16, size: 3.5, delay: 0.7 },
  { id: 3, x: 26, y: 78, size: 2.5, delay: 1.3 },
  { id: 4, x: 76, y: 82, size: 3.5, delay: 0.4 },
  { id: 5, x: 48, y: 12, size: 2.5, delay: 1.8 },
  { id: 6, x: 10, y: 52, size: 3, delay: 1.0 },
  { id: 7, x: 90, y: 56, size: 2.5, delay: 2.1 },
  { id: 8, x: 60, y: 88, size: 3, delay: 0.9 },
];

const CrystalCornerSvg: React.FC<{ className: string }> = ({ className }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    aria-hidden="true"
    className={`absolute pointer-events-none ${className}`}
  >
    <g stroke="url(#kroma-frost-stroke)" strokeLinecap="round" strokeWidth="1.4" opacity="0.88">
      <path d="M0 0 L48 48" />
      <path d="M18 18 L34 12" />
      <path d="M18 18 L12 34" />
      <path d="M32 32 L54 24" />
      <path d="M32 32 L24 54" />
      <path d="M48 48 L64 42" />
      <path d="M48 48 L42 64" />
      <path d="M0 16 L24 4" />
      <path d="M16 0 L4 24" />
      <path d="M0 44 L22 30" />
      <path d="M44 0 L30 22" />
      <path d="M0 68 L14 54" />
      <path d="M68 0 L54 14" />
      <path d="M22 30 L34 26" />
      <path d="M30 22 L26 34" />
    </g>
    <g fill="#E0F2FE" opacity="0.65">
      <circle cx="48" cy="48" r="1.8" />
      <circle cx="34" cy="12" r="1.2" />
      <circle cx="12" cy="34" r="1.2" />
      <circle cx="54" cy="24" r="1.4" />
      <circle cx="24" cy="54" r="1.4" />
      <circle cx="64" cy="42" r="1.1" />
      <circle cx="42" cy="64" r="1.1" />
    </g>
    <defs>
      <linearGradient id="kroma-frost-stroke" x1="0" y1="0" x2="72" y2="72" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#BAE6FD" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
      </linearGradient>
    </defs>
  </svg>
);

export const FrostOverlay: React.FC<FrostOverlayProps> = ({ active, compact = false }) => {
  const cornerSize = compact ? 'w-[46%] h-[36%]' : 'w-[52%] h-[40%]';

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="frost-layer"
          aria-hidden="true"
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{
            opacity: 1,
            scale: 1,
            transition: { duration: 1.35, ease: [0.22, 1, 0.36, 1] },
          }}
          exit={{
            opacity: 0,
            scale: 1.02,
            transition: { duration: 0.42, ease: [0.4, 0, 0.2, 1] },
          }}
          className="absolute inset-0 z-[29] pointer-events-none overflow-hidden rounded-[inherit] frost-glass-veil"
        >
          {/* Translucent crystalline ice lattice creeping from edges */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.92 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className="absolute inset-0 frost-crystal-pattern"
          />

          {/* Icy cyan & white inner bezel condensation rim */}
          <div className="absolute inset-0 frost-edge-rim rounded-[inherit]" />

          {/* Four blooming corner ice ferns */}
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.95, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <CrystalCornerSvg className={`${cornerSize} top-0 left-0`} />
            <CrystalCornerSvg className={`${cornerSize} top-0 right-0 -scale-x-100`} />
            <CrystalCornerSvg className={`${cornerSize} bottom-0 left-0 -scale-y-100`} />
            <CrystalCornerSvg className={`${cornerSize} bottom-0 right-0 -scale-x-100 -scale-y-100`} />
          </motion.div>

          {/* Slow glacial shimmer sweeping across frozen surface */}
          <div className="absolute inset-0 frost-glint-sweep" />

          {/* Tiny floating frost crystals */}
          {FROST_MOTES.map((mote) => (
            <motion.span
              key={mote.id}
              className="frost-mote"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{
                opacity: [0.25, 0.85, 0.25],
                scale: [0.85, 1.2, 0.85],
                y: [0, -4, 0],
              }}
              transition={{
                duration: 3.4 + mote.delay * 0.6,
                repeat: Infinity,
                delay: mote.delay,
                ease: 'easeInOut',
              }}
              style={{
                left: `${mote.x}%`,
                top: `${mote.y}%`,
                width: `${compact ? Math.max(2, mote.size * 0.8) : mote.size}px`,
                height: `${compact ? Math.max(2, mote.size * 0.8) : mote.size}px`,
              }}
            />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
