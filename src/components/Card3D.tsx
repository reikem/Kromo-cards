import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { Music, QrCode, Volume2 } from 'lucide-react';
import type { Photocard } from '../types/kromacard';
import { useIdleFreeze } from '../hooks/useIdleFreeze';
import { buildFilterCss, generateCardQRDataUrl } from '../utils/cardExporter';
import {
  getCelebrationSpec,
  getFrameLayoutSpec,
  getFrameShapeClipPath,
} from '../utils/frameShapes';
import { getHoloTextureOverlayUrl } from '../utils/holoTextures';
import { buildLayerFilterCss, buildLayerMaskCss } from '../utils/layerMasks';
import { soundEngine } from '../utils/soundEngine';
import { isSvgDataUrl } from '../utils/svgSignature';
import { FrostOverlay } from './FrostOverlay';

interface TiltSparkleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  depth: number;
  kind: 'dot' | 'glint';
  duration: number;
  delay: number;
  phase: number;
}

const TILT_SPARKLES: TiltSparkleSpec[] = [
  { id: 1, x: 14, y: 18, size: 10, depth: 0.9, kind: 'glint', duration: 2.1, delay: -0.2, phase: 0.1 },
  { id: 2, x: 82, y: 15, size: 12, depth: 1.15, kind: 'glint', duration: 2.5, delay: -0.9, phase: 0.25 },
  { id: 3, x: 26, y: 36, size: 5, depth: 0.65, kind: 'dot', duration: 1.9, delay: -0.5, phase: 0.4 },
  { id: 4, x: 74, y: 32, size: 6, depth: 0.85, kind: 'dot', duration: 2.3, delay: -1.1, phase: 0.52 },
  { id: 5, x: 52, y: 22, size: 9, depth: 1.0, kind: 'glint', duration: 2.8, delay: -0.4, phase: 0.68 },
  { id: 6, x: 19, y: 58, size: 5, depth: 0.75, kind: 'dot', duration: 2.2, delay: -1.4, phase: 0.8 },
  { id: 7, x: 86, y: 54, size: 11, depth: 1.2, kind: 'glint', duration: 2.4, delay: -0.7, phase: 0.15 },
  { id: 8, x: 64, y: 66, size: 5, depth: 0.7, kind: 'dot', duration: 1.8, delay: -1.6, phase: 0.33 },
  { id: 9, x: 35, y: 74, size: 10, depth: 1.05, kind: 'glint', duration: 2.6, delay: -0.3, phase: 0.58 },
  { id: 10, x: 78, y: 79, size: 5, depth: 0.8, kind: 'dot', duration: 2.0, delay: -1.2, phase: 0.74 },
  { id: 11, x: 12, y: 80, size: 4, depth: 0.6, kind: 'dot', duration: 2.4, delay: -0.8, phase: 0.9 },
  { id: 12, x: 46, y: 50, size: 8, depth: 0.95, kind: 'glint', duration: 2.7, delay: -1.5, phase: 0.46 },
  { id: 13, x: 60, y: 12, size: 4, depth: 0.7, kind: 'dot', duration: 2.0, delay: -0.6, phase: 0.62 },
  { id: 14, x: 90, y: 38, size: 4, depth: 0.8, kind: 'dot', duration: 2.3, delay: -1.3, phase: 0.2 },
  { id: 15, x: 8, y: 42, size: 5, depth: 0.9, kind: 'dot', duration: 2.1, delay: -1.0, phase: 0.78 },
  { id: 16, x: 68, y: 88, size: 9, depth: 1.1, kind: 'glint', duration: 2.5, delay: -0.1, phase: 0.37 },
];

export interface DroppedStickerPayload {
  stickerId: string;
  name: string;
  content: string;
  isImage: boolean;
  bgColor?: string;
  textColor?: string;
}

interface Card3DProps {
  card: Photocard;
  rotateY?: number;
  rotateX?: number;
  autoSpin?: boolean;
  interactiveTilt?: boolean;
  compact?: boolean;
  disableIdleFrost?: boolean;
  onStickerDrag?: (stickerId: string, x: number, y: number) => void;
  onStickerDrop?: (sticker: DroppedStickerPayload, x: number, y: number) => void;
  onCardClick?: () => void;
  onQrClick?: () => void;
}

export const Card3D: React.FC<Card3DProps> = ({
  card,
  rotateY = 0,
  rotateX = 0,
  autoSpin = false,
  interactiveTilt = true,
  compact = false,
  disableIdleFrost = false,
  onStickerDrag,
  onStickerDrop,
  onCardClick,
  onQrClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pointerTilt, setPointerTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const [spinDeg, setSpinDeg] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [imgError, setImgError] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
  const [isDropHover, setIsDropHover] = useState(false);

  // Smooth spring-physics 3D tilt driven by Framer Motion
  const rawRx = useMotionValue(rotateX);
  const rawRy = useMotionValue(rotateY);
  const rawSpin = useMotionValue(0);
  const rawLift = useMotionValue(0);
  const springRx = useSpring(rawRx, { stiffness: 300, damping: 28, mass: 0.55 });
  const springRy = useSpring(rawRy, { stiffness: 300, damping: 28, mass: 0.55 });
  const springLift = useSpring(rawLift, { stiffness: 360, damping: 30 });
  const combinedRotateY = useTransform([springRy, rawSpin], ([ry, sp]) => (ry as number) + (sp as number));

  const isCardFrozen = useIdleFreeze(!disableIdleFrost && !autoSpin && !draggingStickerId);

  useEffect(() => {
    setImgError(false);
  }, [card.photoUrl]);

  useEffect(() => {
    let active = true;
    void generateCardQRDataUrl(card.id)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [card.id]);

  useEffect(() => {
    rawRx.set(rotateX + pointerTilt.rx);
    rawRy.set(rotateY + pointerTilt.ry);
  }, [rotateX, rotateY, pointerTilt.rx, pointerTilt.ry, rawRx, rawRy]);

  useEffect(() => {
    if (!autoSpin) {
      setSpinDeg(0);
      rawSpin.set(0);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setSpinDeg((prev) => {
        const next = (prev + dt * 42) % 360;
        rawSpin.set(next);
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin, rawSpin]);

  const updateTiltFromClientPoint = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    if (draggingStickerId && onStickerDrag) {
      onStickerDrag(
        draggingStickerId,
        Math.max(4, Math.min(96, Math.round(px * 92 + 4))),
        Math.max(4, Math.min(96, Math.round(py * 92 + 4)))
      );
      return;
    }

    if (!interactiveTilt) return;
    const nextRx = (0.5 - py) * 20;
    const nextRy = (px - 0.5) * 24;
    rawLift.set(compact ? 8 : 14);
    setPointerTilt({
      rx: nextRx,
      ry: nextRy,
      gx: px * 100,
      gy: py * 100,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updateTiltFromClientPoint(e.clientX, e.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    updateTiltFromClientPoint(touch.clientX, touch.clientY);
  };

  const handlePointerLeave = () => {
    setDraggingStickerId(null);
    rawLift.set(0);
    setPointerTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const handlePlaySong = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!card.concert) return;
    if (isPlayingAudio) {
      soundEngine.stopSnippet();
      setIsPlayingAudio(false);
    } else {
      setIsPlayingAudio(true);
      soundEngine.playSnippet(card.concert.audioPresetId, card.concert.customAudioUrl, () => {
        setIsPlayingAudio(false);
      });
    }
  };

  const prismAngle = Math.round(
    118 + pointerTilt.ry * 2.6 - pointerTilt.rx * 1.4 + (autoSpin ? spinDeg * 0.9 : 0)
  );
  const shaderVars = {
    '--gx': `${pointerTilt.gx.toFixed(1)}%`,
    '--gy': `${pointerTilt.gy.toFixed(1)}%`,
    '--prism-angle': `${prismAngle}deg`,
  } as React.CSSProperties;

  const frameBackground = (() => {
    if (card.frameStyle === 'gold') {
      return 'gold-foil-gradient';
    }
    if (card.frameStyle === 'holo') {
      return 'prism-foil-gradient holo-foil-animated';
    }
    if (card.frameStyle === 'polaroid') {
      return 'bg-slate-100';
    }
    if (card.frameStyle === 'neon-cyber') {
      return 'neon-cyber-gradient holo-foil-animated';
    }
    if (card.frameStyle === 'royal-velvet') {
      return 'royal-velvet-gradient';
    }
    if (card.frameStyle === 'sakura-pearl') {
      return 'sakura-pearl-gradient holo-foil-animated';
    }
    if (card.frameStyle === 'liquid-chrome') {
      return 'liquid-chrome-gradient holo-foil-animated';
    }
    if (card.frameStyle === 'fc-toty') {
      return 'fc-toty-frame';
    }
    if (card.frameStyle === 'fc-utoty') {
      return 'fc-utoty-frame';
    }
    if (card.frameStyle === 'fc-icon') {
      return 'fc-icon-frame';
    }
    if (card.frameStyle === 'fc-record-breaker') {
      return 'fc-record-breaker-frame';
    }
    if (card.frameStyle === 'fc-thunder') {
      return 'fc-thunder-frame';
    }
    if (card.frameStyle === 'fc-plasma-fire') {
      return 'fc-plasma-fire-frame';
    }
    if (card.frameStyle === 'fireworks-gala') {
      return 'fireworks-gala-frame';
    }
    return '';
  })();

  const customFrameStyle =
    card.frameStyle === 'custom' || card.frameStyle === 'stadium'
      ? {
          background: `linear-gradient(135deg, ${card.primaryColor}, ${card.secondaryColor})`,
        }
      : undefined;

  const holoOverlayUrl = card.customTextureUrl || getHoloTextureOverlayUrl(card.texture);

  const textureClass = (() => {
    if (holoOverlayUrl) return '';
    if (card.texture === 'prism') return 'prism-foil-gradient holo-foil-animated mix-blend-color-dodge';
    if (card.texture === 'stadium') return 'stadium-beams-pattern mix-blend-screen';
    if (card.texture === 'gold-relief') return 'gold-foil-gradient mix-blend-soft-light';
    if (card.texture === 'carbon') return 'carbon-weave-pattern mix-blend-overlay';
    if (card.texture === 'aurora-foil') return 'aurora-foil-pattern holo-foil-animated mix-blend-screen';
    if (card.texture === 'cyber-grid') return 'cyber-grid-pattern mix-blend-screen';
    if (card.texture === 'velvet-satin') return 'velvet-satin-pattern mix-blend-soft-light';
    if (card.texture === 'chrome-liquid') return 'chrome-liquid-pattern holo-foil-animated mix-blend-color-dodge';
    return '';
  })();

  const shineOpacity = Math.max(0, Math.min(1, card.shineIntensity / 100));
  const effectiveShape =
    card.frameShape || (card.frameStyle === 'polaroid' ? 'polaroid' : 'rectangulo');
  const isPolaroid = card.frameStyle === 'polaroid' || effectiveShape === 'polaroid';
  const shapeClipPath = getFrameShapeClipPath(effectiveShape);
  const frameLayout = getFrameLayoutSpec(effectiveShape);
  const celebrationSpec = getCelebrationSpec(card.frameCelebration);
  const uploadedBorderStyle =
    card.customFrameUrl && card.customFrameMode !== 'overlay'
      ? {
          backgroundImage: `url(${card.customFrameUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : undefined;
  const effectiveCustomFrameStyle =
    uploadedBorderStyle ||
    customFrameStyle ||
    (celebrationSpec
      ? {
          background: `linear-gradient(135deg, ${card.primaryColor || celebrationSpec.primaryColor}, ${card.secondaryColor || celebrationSpec.secondaryColor})`,
        }
      : undefined);
  const isLongTitle = card.title.length > 20;
  const visibleImageLayers = (card.imageLayers || []).filter((l) => l && l.visible && l.url);

  // Dynamic tilt energy driving gold dust & holographic glints (pointer, touch, or autoSpin)
  const spinEnergy = autoSpin ? Math.abs(Math.sin((spinDeg * Math.PI) / 180)) * 0.78 : 0;
  const pointerTiltEnergy = Math.min(1, Math.hypot(pointerTilt.rx, pointerTilt.ry) / 12);
  const tiltEnergy = Math.max(pointerTiltEnergy, spinEnergy);
  const sparkleParallaxX = autoSpin
    ? Math.sin((spinDeg * Math.PI) / 180) * 12
    : (pointerTilt.gx - 50) * 0.24;
  const sparkleParallaxY = autoSpin
    ? Math.cos((spinDeg * Math.PI) / 180) * 6
    : (pointerTilt.gy - 50) * 0.24;
  const useGoldSparkles =
    card.frameStyle === 'gold' ||
    card.frameStyle === 'fc-utoty' ||
    card.frameStyle === 'fc-icon' ||
    card.textFinish === 'oro';
  const sparkleLayerOpacity =
    shineOpacity > 0.05
      ? Math.min(0.95, Math.max(0.08, tiltEnergy * 0.92 + 0.06) * Math.max(0.4, shineOpacity))
      : 0;

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!onStickerDrop) return;
    if (e.dataTransfer.types.includes('application/kromacard-sticker')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDropHover) setIsDropHover(true);
    }
  };

  const handleDragLeave = () => {
    if (isDropHover) setIsDropHover(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!onStickerDrop) return;
    const raw = e.dataTransfer.getData('application/kromacard-sticker');
    setIsDropHover(false);
    if (!raw) return;
    e.preventDefault();
    try {
      const payload = JSON.parse(raw) as DroppedStickerPayload;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      onStickerDrop(
        payload,
        Math.max(4, Math.min(96, Math.round(px * 92 + 4))),
        Math.max(4, Math.min(96, Math.round(py * 92 + 4)))
      );
    } catch {
      // ignore invalid drag payload
    }
  };

  const textFinish = card.textFinish || 'solid';
  const textFinishClass =
    textFinish === 'oro'
      ? 'text-finish-oro'
      : textFinish === 'plata'
        ? 'text-finish-plata'
        : textFinish === 'holografico'
          ? 'text-finish-holografico'
          : '';
  const customTextColor =
    textFinish === 'solid' && card.textColor ? card.textColor : undefined;
  const underTextStickers = card.stickers.filter((s) => s.layer === 'under-text');
  const overTextStickers = card.stickers.filter((s) => s.layer !== 'under-text');

  const renderStickerNode = (
    stk: Photocard['stickers'][number],
    zClass: string
  ) => (
    <div
      key={stk.id}
      onPointerDown={(e) => {
        if (onStickerDrag) {
          e.stopPropagation();
          setDraggingStickerId(stk.id);
        }
      }}
      style={{
        left: `${stk.x}%`,
        top: `${stk.y}%`,
        transform: `translate(-50%, -50%) scale(${stk.scale}) rotate(${stk.rotation}deg)`,
      }}
      className={`absolute ${zClass} select-none ${
        onStickerDrag ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
      }`}
    >
      {stk.isImage ? (
        <img
          src={stk.content}
          alt={stk.name}
          referrerPolicy="no-referrer"
          className="w-11 h-11 object-contain drop-shadow-md"
        />
      ) : stk.content.length <= 2 ? (
        <span className="text-2xl drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
          {stk.content}
        </span>
      ) : (
        <span
          className="px-2 py-0.5 rounded-md text-[10px] font-display font-bold tracking-wide shadow-md"
          style={{
            backgroundColor: stk.bgColor || '#F59E0B',
            color: stk.textColor || '#0B0D14',
          }}
        >
          {stk.content}
        </span>
      )}
    </div>
  );

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerUp={() => setDraggingStickerId(null)}
      onTouchMove={handleTouchMove}
      onTouchEnd={handlePointerLeave}
      onTouchCancel={handlePointerLeave}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={onCardClick}
      className={`perspective-1200 select-none ${compact ? 'w-full aspect-[54/85]' : 'w-full max-w-[330px] aspect-[54/85] mx-auto'} ${onCardClick ? 'cursor-pointer' : ''} ${
        isDropHover ? 'ring-2 ring-sky-400 ring-offset-4 ring-offset-[#131622] rounded-[26px]' : ''
      }`}
    >
      <motion.div
        className="relative w-full h-full preserve-3d"
        style={{
          rotateX: springRx,
          rotateY: combinedRotateY,
          z: springLift,
          ...shaderVars,
        }}
      >
        {/* FRONT FACE (ANVERSO) */}
        <div
          className={`absolute inset-0 backface-hidden rounded-[22px] p-[6px] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden ${
            effectiveCustomFrameStyle ? '' : frameBackground
          }`}
          style={{
            ...(effectiveCustomFrameStyle || {}),
            ...(shapeClipPath ? { clipPath: shapeClipPath } : {}),
          }}
        >
          <div
            className={`relative w-full h-full rounded-[17px] overflow-hidden flex flex-col ${
              isPolaroid ? 'bg-white text-slate-900' : 'bg-[#111524] text-slate-100'
            }`}
            style={{
              padding: frameLayout.frontPlatePadding,
              ...(shapeClipPath ? { clipPath: shapeClipPath } : {}),
            }}
          >
            {/* Photo Viewport */}
            <div className="relative flex-1">
              <div
                className={`absolute inset-0 z-[1] overflow-hidden bg-slate-900 ${
                  frameLayout.photoClipPath ? '' : isPolaroid ? 'rounded-[8px]' : 'rounded-[12px]'
                }`}
                style={
                  frameLayout.photoClipPath ? { clipPath: frameLayout.photoClipPath } : undefined
                }
              >
                {!imgError ? (
                  <img
                    src={card.photoUrl}
                    alt={card.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover"
                    style={{
                      filter: buildFilterCss(card.filterSnapshot),
                      objectPosition: frameLayout.photoObjectPosition,
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 p-4 text-center">
                    <span className="text-3xl mb-2">{card.countryFlag}</span>
                    <span className="text-xs font-medium text-slate-300 line-clamp-2">
                      {card.title}
                    </span>
                  </div>
                )}

                {/* Composed Multi-Image Layers (fade mask, blend mode, transform & filters) */}
                {visibleImageLayers.map((layer) => {
                  const maskCss = buildLayerMaskCss(layer.fadeDirection, layer.fadeStrength);
                  return (
                    <img
                      key={layer.id}
                      src={layer.url}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="absolute w-full h-full object-contain pointer-events-none select-none z-[1]"
                      style={{
                        left: `${layer.x}%`,
                        top: `${layer.y}%`,
                        transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotation}deg)`,
                        opacity: Math.max(0, Math.min(1, layer.opacity / 100)),
                        mixBlendMode: layer.blendMode,
                        filter: buildLayerFilterCss(layer),
                        ...(maskCss
                          ? {
                              maskImage: maskCss,
                              WebkitMaskImage: maskCss,
                            }
                          : {}),
                      }}
                    />
                  );
                })}

                {/* Legibility Gradient Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/25 pointer-events-none z-[2]" />

                {/* Dynamic Texture & High-Res Holographic Foil Overlay */}
                {holoOverlayUrl ? (
                  <img
                    src={holoOverlayUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 z-[4] w-full h-full object-cover pointer-events-none mix-blend-screen transition-transform duration-150 ease-out"
                    style={{
                      opacity: Math.max(0.18, shineOpacity * 0.85),
                      transform: `scale(1.08) translate(${((pointerTilt.gx - 50) * 0.16).toFixed(1)}px, ${((pointerTilt.gy - 50) * 0.16).toFixed(1)}px)`,
                    }}
                  />
                ) : (
                  card.texture !== 'none' && (
                    <div
                      className={`absolute inset-0 z-[4] pointer-events-none ${textureClass}`}
                      style={{ opacity: shineOpacity * 0.55 }}
                    />
                  )
                )}
                <div
                  className="absolute inset-0 z-[5] pointer-events-none mix-blend-overlay"
                  style={{
                    opacity: shineOpacity * 0.78,
                    background: `radial-gradient(circle at ${pointerTilt.gx}% ${pointerTilt.gy}%, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.2) 32%, transparent 72%)`,
                  }}
                />

                {/* Layered CSS Prismatic Diffraction & Specular Ribbon Shaders */}
                {shineOpacity > 0.08 && (
                  <>
                    <div
                      className="card-prism-shader z-[5]"
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(0.68, (0.14 + tiltEnergy * 0.62) * shineOpacity),
                      }}
                    />
                    <div
                      className="card-refraction-bands z-[5]"
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(0.75, (0.16 + tiltEnergy * 0.68) * shineOpacity),
                      }}
                    />
                    <div
                      className="card-specular-ribbon z-[5]"
                      aria-hidden="true"
                      style={{
                        opacity: Math.min(0.85, (0.12 + tiltEnergy * 0.74) * shineOpacity),
                      }}
                    />
                  </>
                )}

                {/* Additional Card Visual Effect Overlay */}
                {card.cardEffect === 'sparkle-dust' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-sparkle-dust mix-blend-screen opacity-90" />
                )}
                {card.cardEffect === 'prism-rays' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-prism-rays mix-blend-screen opacity-85" />
                )}
                {card.cardEffect === 'aurora-glow' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none aurora-foil-pattern mix-blend-screen opacity-75" />
                )}
                {card.cardEffect === 'scanlines-crt' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-scanlines-crt opacity-70" />
                )}
                {card.cardEffect === 'vignette-noir' && (
                  <div
                    className="absolute inset-0 z-[6] pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.82) 100%)',
                    }}
                  />
                )}
                {card.cardEffect === 'cyber-glitch' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-cyber-glitch mix-blend-screen opacity-85" />
                )}
                {card.cardEffect === 'rainbow-edge' && (
                  <div
                    className="absolute inset-0 z-[6] pointer-events-none rounded-[inherit]"
                    style={{
                      boxShadow:
                        'inset 0 0 0 2px rgba(56,189,248,0.6), inset 0 0 18px rgba(232,121,249,0.55)',
                    }}
                  />
                )}
                {card.cardEffect === 'confetti-shimmer' && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-confetti-shimmer mix-blend-screen opacity-90" />
                )}
                {(card.cardEffect === 'fireworks' || card.frameStyle === 'fireworks-gala') && (
                  <div className="fireworks-canvas z-[7]" aria-hidden="true">
                    <span
                      className="firework-burst"
                      style={
                        {
                          '--fw-x': '24%',
                          '--fw-y': '28%',
                          '--fw-delay': '0s',
                          '--fw-c1': '#fde047',
                          '--fw-c2': '#38bdf8',
                          '--fw-c3': '#f472b6',
                        } as React.CSSProperties
                      }
                    />
                    <span
                      className="firework-burst"
                      style={
                        {
                          '--fw-x': '76%',
                          '--fw-y': '24%',
                          '--fw-delay': '-0.9s',
                          '--fw-c1': '#f472b6',
                          '--fw-c2': '#fde047',
                          '--fw-c3': '#34d399',
                        } as React.CSSProperties
                      }
                    />
                    <span
                      className="firework-burst"
                      style={
                        {
                          '--fw-x': '50%',
                          '--fw-y': '46%',
                          '--fw-delay': '-1.7s',
                          '--fw-c1': '#38bdf8',
                          '--fw-c2': '#fb923c',
                          '--fw-c3': '#ffffff',
                        } as React.CSSProperties
                      }
                    />
                  </div>
                )}
                {(card.cardEffect === 'fc-lightning' || card.frameStyle === 'fc-thunder') && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-fc-lightning mix-blend-screen opacity-85" />
                )}
                {(card.cardEffect === 'fc-toty-crystals' || card.frameStyle === 'fc-toty' || card.frameStyle === 'fc-utoty') && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-fc-toty-crystals mix-blend-screen opacity-75" />
                )}
                {(card.cardEffect === 'fc-flame-aura' || card.frameStyle === 'fc-plasma-fire') && (
                  <div className="absolute inset-0 z-[6] pointer-events-none effect-fc-flame-aura mix-blend-screen opacity-85" />
                )}

                {/* Dynamic Tilt Particles (Gold Dust & Holographic Sparkles) */}
                {sparkleLayerOpacity > 0 && (
                  <div
                    className="tilt-sparkle-layer z-[7] mix-blend-screen"
                    aria-hidden="true"
                    style={{ opacity: sparkleLayerOpacity }}
                  >
                    {TILT_SPARKLES.map((sp) => {
                      const hue = Math.round(
                        (pointerTilt.gx * 2.4 + pointerTilt.gy * 1.6 + sp.phase * 360 + (autoSpin ? spinDeg : 0)) % 360
                      );
                      const dx = sparkleParallaxX * sp.depth;
                      const dy = sparkleParallaxY * sp.depth;
                      const bg = useGoldSparkles
                        ? sp.kind === 'glint'
                          ? 'linear-gradient(135deg, #fffbeb 0%, #fde68a 45%, #f59e0b 100%)'
                          : 'radial-gradient(circle, #fffbeb 0%, #fde047 55%, rgba(245,158,11,0) 100%)'
                        : sp.kind === 'glint'
                          ? `linear-gradient(135deg, #ffffff 0%, hsl(${hue}, 96%, 76%) 55%, hsl(${(hue + 58) % 360}, 92%, 72%) 100%)`
                          : `radial-gradient(circle, #ffffff 0%, hsl(${hue}, 95%, 74%) 55%, transparent 100%)`;
                      const glow = useGoldSparkles
                        ? '0 0 8px rgba(253, 224, 71, 0.85)'
                        : `0 0 8px hsla(${hue}, 95%, 72%, 0.85)`;
                      const distToLight = Math.hypot(sp.x - pointerTilt.gx, sp.y - pointerTilt.gy);
                      const localBoost = Math.max(0.28, 1 - distToLight / 88);
                      const scaledSize = compact ? Math.max(3, sp.size * 0.72) : sp.size;
                      return (
                        <span
                          key={sp.id}
                          className={sp.kind === 'glint' ? 'tilt-holo-glint' : 'tilt-particle'}
                          style={
                            {
                              left: `${sp.x}%`,
                              top: `${sp.y}%`,
                              width: `${scaledSize}px`,
                              height: `${scaledSize}px`,
                              background: bg,
                              boxShadow: sp.kind === 'dot' ? glow : undefined,
                              filter: sp.kind === 'glint' ? `drop-shadow(${glow})` : undefined,
                              opacity: Math.min(1, localBoost * (0.45 + tiltEnergy * 0.85)),
                              transform: `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0) rotate(${Math.round(sp.phase * 90 + pointerTilt.ry * 2)}deg) scale(${(0.75 + localBoost * 0.55).toFixed(2)})`,
                              '--tp-dur': `${sp.duration}s`,
                              '--tp-delay': `${sp.delay}s`,
                            } as React.CSSProperties
                          }
                        />
                      );
                    })}
                    {/* Sweeping prismatic sheen reacting directly to tilt angle */}
                    <div
                      className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                      style={{
                        opacity: Math.min(0.65, tiltEnergy * 0.72),
                        background: useGoldSparkles
                          ? `linear-gradient(${Math.round(115 + pointerTilt.ry * 1.8)}deg, transparent 22%, rgba(254,240,138,0.28) 46%, rgba(255,255,255,0.45) 50%, rgba(245,158,11,0.2) 54%, transparent 78%)`
                          : `linear-gradient(${Math.round(115 + pointerTilt.ry * 2)}deg, transparent 20%, rgba(56,189,248,0.26) 40%, rgba(255,255,255,0.42) 50%, rgba(232,121,249,0.28) 60%, transparent 80%)`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Top-left OVR / Edition Badge (adapts inset to frame shape) */}
              <div
                style={{ ...frameLayout.topLeftInset, transform: 'translateZ(10px)' }}
                className={`absolute z-20 rounded-xl bg-[#0B0D14]/75 backdrop-blur-md border border-white/10 flex flex-col items-center leading-none ${
                  frameLayout.narrowShape || compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
                }`}
              >
                <span
                  className={`font-display font-extrabold tabular-nums ${
                    compact || frameLayout.narrowShape ? 'text-sm' : 'text-xl'
                  } ${textFinishClass}`}
                  style={
                    textFinishClass
                      ? undefined
                      : {
                          color:
                            customTextColor ||
                            (card.frameStyle === 'gold' ? '#FDE68A' : card.primaryColor),
                        }
                  }
                >
                  {card.ratingOrBadge}
                </span>
                <span
                  className={`text-[8px] font-bold tracking-wider mt-0.5 max-w-[54px] truncate ${
                    textFinishClass || 'text-slate-200'
                  }`}
                  style={customTextColor ? { color: customTextColor } : undefined}
                >
                  {card.categoryLabel}
                </span>
                <span className="text-[11px] mt-0.5">{card.countryFlag}</span>
              </div>

              {/* Top-right serial / celebration tag (adapts inset to frame shape) */}
              <div
                style={frameLayout.topRightInset}
                className="absolute z-20 text-right pointer-events-none flex flex-col items-end gap-0.5 max-w-[44%]"
              >
                <span
                  className={`font-mono-num text-[9px] font-semibold drop-shadow truncate max-w-full ${
                    textFinishClass || 'text-white/90'
                  }`}
                  style={customTextColor ? { color: customTextColor } : undefined}
                >
                  {card.serialCode}
                </span>
                {celebrationSpec && (
                  <span className="text-[9px] font-semibold text-amber-200 drop-shadow truncate max-w-full">
                    {celebrationSpec.emblem} {celebrationSpec.label}
                  </span>
                )}
              </div>

              {/* Title & Subtitle inside photo bottom (adapts alignment, width & line-clamp to frame) */}
              <div
                style={{ ...frameLayout.bottomOverlayInset, transform: 'translateZ(12px)' }}
                className={`absolute z-20 pointer-events-none ${
                  frameLayout.centerBottom ? 'text-center' : 'text-left'
                }`}
              >
                <h3
                  className={`font-display font-bold leading-tight line-clamp-2 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                    textFinishClass || 'text-white'
                  } ${
                    compact || frameLayout.narrowShape
                      ? isLongTitle
                        ? 'text-xs'
                        : 'text-sm'
                      : isLongTitle
                        ? 'text-base'
                        : 'text-lg'
                  }`}
                  style={customTextColor ? { color: customTextColor } : undefined}
                >
                  {card.title}
                </h3>
                {card.subtitle && (
                  <p
                    className={`text-[10px] truncate mt-0.5 drop-shadow ${
                      textFinishClass || 'text-slate-200/95'
                    }`}
                    style={customTextColor ? { color: customTextColor } : undefined}
                  >
                    {card.subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Stickers Under Text (movable anywhere across full card front, rendered beneath text z-20) */}
            {underTextStickers.map((stk) => renderStickerNode(stk, 'z-[12]'))}

            {/* Stickers Over Text (movable anywhere across full card front, rendered above text z-20) */}
            {overTextStickers.map((stk) => renderStickerNode(stk, 'z-[25]'))}

            {/* Uploaded Transparent PNG Frame Overlay (when customFrameMode === 'overlay') */}
            {card.customFrameUrl && card.customFrameMode === 'overlay' && (
              <img
                src={card.customFrameUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none z-[28]"
              />
            )}

            {/* Bottom Metadata Strip (Lugar, Fecha, Edición - adapts width & alignment to frame) */}
            <div
              style={frameLayout.footerPadding}
              className={`relative z-20 pt-1.5 flex items-center gap-1.5 ${
                frameLayout.centerBottom ? 'justify-center text-center' : 'justify-between text-left'
              } ${isPolaroid ? 'text-slate-700' : 'text-slate-300'}`}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`font-semibold truncate ${
                    compact || frameLayout.narrowShape ? 'text-[10px]' : 'text-xs'
                  } ${
                    textFinishClass || (isPolaroid ? 'text-slate-900' : 'text-slate-100')
                  }`}
                  style={customTextColor ? { color: customTextColor } : undefined}
                >
                  {card.location}
                </p>
                <p
                  className={`text-[9px] truncate ${
                    textFinishClass || 'text-slate-400'
                  }`}
                  style={customTextColor ? { color: customTextColor } : undefined}
                >
                  {card.eventDate} · {card.editionLabel}
                </p>
              </div>
              {card.concert?.enabled && (
                <button
                  type="button"
                  onClick={handlePlaySong}
                  title={card.concert.favoriteSong}
                  className={`shrink-0 min-h-[28px] min-w-[28px] px-1.5 rounded-lg flex items-center gap-1 text-[10px] font-medium transition-colors ${
                    isPlayingAudio
                      ? 'bg-sky-500 text-slate-950'
                      : isPolaroid
                        ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                        : 'bg-white/10 text-sky-300 hover:bg-white/20'
                  }`}
                >
                  {isPlayingAudio ? <Volume2 className="w-3 h-3" /> : <Music className="w-3 h-3" />}
                  {!compact && !frameLayout.narrowShape && <span>Audio</span>}
                </button>
              )}
            </div>

            {/* Dynamic Fresnel Rim Highlight */}
            <div
              className="card-edge-fresnel z-[27]"
              aria-hidden="true"
              style={{ opacity: Math.min(0.95, 0.25 + tiltEnergy * 0.7) }}
            />

            {/* Idle Frost / Freeze Animation */}
            <FrostOverlay active={isCardFrozen} compact={compact} />
          </div>
        </div>

        {/* BACK FACE (REVERSO) */}
        <div
          className={`absolute inset-0 backface-hidden rotate-y-180 rounded-[22px] p-[6px] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden ${
            effectiveCustomFrameStyle ? '' : frameBackground
          }`}
          style={{
            ...(effectiveCustomFrameStyle || {}),
            ...(shapeClipPath ? { clipPath: shapeClipPath } : {}),
          }}
        >
          <div
            className="relative w-full h-full rounded-[17px] bg-[#0F1322] text-slate-100 flex flex-col justify-between overflow-hidden"
            style={{
              ...frameLayout.backPadding,
              ...(shapeClipPath ? { clipPath: shapeClipPath } : {}),
            }}
          >
            {card.backBackdropUrl && (
              <>
                <img
                  src={card.backBackdropUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                  style={{ objectPosition: frameLayout.photoObjectPosition }}
                />
                <div
                  className="absolute inset-0 bg-gradient-to-b from-[#0B0D14]/75 via-[#0F1322]/70 to-[#0B0D14]/90 pointer-events-none"
                  aria-hidden="true"
                />
              </>
            )}
            {/* Subtle holographic texture on back */}
            <div
              className="absolute inset-0 pointer-events-none opacity-15 prism-foil-gradient"
              aria-hidden="true"
            />

            <div className={`relative z-10 ${frameLayout.backHeaderCentered ? 'text-center px-2' : ''}`}>
              <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400 font-mono-num border-b border-white/10 pb-1">
                <span className="truncate">{card.serialCode}</span>
                <span className="shrink-0">{card.eventDate}</span>
              </div>
              <h4
                className={`font-display font-bold text-white mt-1.5 line-clamp-1 ${
                  frameLayout.narrowShape ? 'text-xs' : 'text-sm'
                }`}
              >
                {card.title}
              </h4>
              <p className="text-[10px] text-slate-400 truncate">{card.location}</p>
            </div>

            {/* Stats Grid */}
            <div className="relative z-10 grid grid-cols-3 gap-1 my-1.5 bg-white/[0.04] rounded-xl p-1.5 border border-white/10">
              {card.stats.slice(0, 6).map((st, idx) => (
                <div key={idx} className="text-center py-0.5 min-w-0">
                  <div className="text-[8px] font-semibold tracking-wider text-slate-400 truncate">
                    {st.label}
                  </div>
                  <div
                    className={`font-mono-num font-bold ${
                      frameLayout.narrowShape ? 'text-xs' : 'text-sm'
                    }`}
                    style={{ color: card.frameStyle === 'gold' ? '#FDE68A' : '#38BDF8' }}
                  >
                    {st.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Exclusive Author Message */}
            <div className="relative z-10 bg-white/[0.03] rounded-xl p-2 border border-white/10">
              <div className="text-[8px] font-semibold text-slate-400 mb-0.5">
                Nota del autor
              </div>
              <p className="text-[10px] leading-snug text-slate-200 line-clamp-2">
                {card.authorMessage || 'Recuerdo guardado en Kromacard.'}
              </p>
            </div>

            {/* Digital Autograph & Scannable QR Code */}
            <div
              style={frameLayout.backFooterPadding}
              className="relative z-10 flex items-end justify-between gap-2 mt-1.5"
            >
              <div
                className={`flex-1 min-w-0 bg-white/[0.04] rounded-xl p-1.5 border border-white/10 flex flex-col justify-between ${
                  frameLayout.narrowShape ? 'h-[62px]' : 'h-[72px]'
                }`}
              >
                <span className="text-[8px] font-semibold text-slate-400 truncate">
                  Autógrafo Digital
                </span>
                {card.autographDataUrl ? (
                  <img
                    src={card.autographDataUrl}
                    alt="Autógrafo digital"
                    className={`w-full object-contain ${
                      frameLayout.narrowShape ? 'h-8' : 'h-10'
                    } ${isSvgDataUrl(card.autographDataUrl) ? '' : 'invert'}`}
                  />
                ) : (
                  <span className="text-[11px] italic text-slate-400 font-display truncate">
                    Edición Firmada
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQrClick?.();
                }}
                title="Abrir enlace QR de esta carta"
                className={`${
                  frameLayout.narrowShape ? 'w-[62px] h-[62px] p-1' : 'w-[72px] h-[72px] p-1.5'
                } shrink-0 rounded-xl bg-white flex items-center justify-center shadow-md hover:scale-105 transition-transform`}
              >
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={`QR ${card.serialCode}`} className="w-full h-full object-contain" />
                ) : (
                  <QrCode className="w-8 h-8 text-slate-900" />
                )}
              </button>
            </div>

            {/* Idle Frost / Freeze Animation on Back Face */}
            <FrostOverlay active={isCardFrozen} compact={compact} />
          </div>
        </div>
      </motion.div>
    </div>
  );
};
