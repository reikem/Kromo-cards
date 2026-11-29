import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Printer, X } from 'lucide-react';
import type { Photocard } from '../types/kromacard';
import { renderCardBackDataUrl, renderCardFrontDataUrl } from '../utils/cardExporter';

interface PrintSheetModalProps {
  cards: Photocard[];
  initialCard?: Photocard;
  onClose: () => void;
}

interface RenderedPair {
  id: string;
  title: string;
  frontUrl: string;
  backUrl: string;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export const PrintSheetModal: React.FC<PrintSheetModalProps> = ({
  cards,
  initialCard,
  onClose,
}) => {
  const availableCards = useMemo(() => {
    if (!initialCard) return cards;
    const exists = cards.some((c) => c.id === initialCard.id);
    return exists
      ? cards.map((c) => (c.id === initialCard.id ? initialCard : c))
      : [initialCard, ...cards];
  }, [cards, initialCard]);

  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialCard ? [initialCard.id] : availableCards.slice(0, 2).map((c) => c.id)
  );
  const [cardSize, setCardSize] = useState<'photocard' | 'trading'>('photocard');
  const [includeBack, setIncludeBack] = useState(true);
  const [renderedPairs, setRenderedPairs] = useState<RenderedPair[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [downloadingSheet, setDownloadingSheet] = useState(false);

  useEffect(() => {
    let active = true;
    const buildSheet = async () => {
      setIsRendering(true);
      const targets = availableCards.filter((c) => selectedIds.includes(c.id)).slice(0, 4);
      const results: RenderedPair[] = [];
      for (const c of targets) {
        const frontUrl = await renderCardFrontDataUrl(c);
        const backUrl = includeBack ? await renderCardBackDataUrl(c) : '';
        results.push({ id: c.id, title: c.title, frontUrl, backUrl });
      }
      if (active) {
        setRenderedPairs(results);
        setIsRendering(false);
      }
    };
    void buildSheet();
    return () => {
      active = false;
    };
  }, [availableCards, selectedIds, includeBack]);

  const toggleCard = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const widthMm = cardSize === 'photocard' ? 54 : 63;
  const heightMm = cardSize === 'photocard' ? 85 : 88;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md overflow-y-auto p-4 md:p-8">
      <div className="max-w-5xl mx-auto bg-[#131622] border border-white/10 rounded-3xl p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white">
              Pliego A4 Listo para Imprimir
            </h2>
            <p className="text-xs md:text-sm text-slate-400 mt-0.5">
              Selecciona hasta 4 cartas. Incluye guías de corte y código QR escaneable en el reverso.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Options */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <div className="text-xs font-semibold text-slate-400 mb-2">
              Cartas en este pliego ({selectedIds.length}/4)
            </div>
            <div className="flex flex-wrap gap-2">
              {availableCards.map((c) => {
                const active = selectedIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCard(c.id)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                      active
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                    <span className="truncate max-w-[150px]">{c.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-1.5">Formato físico</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCardSize('photocard')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                    cardSize === 'photocard'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  54 × 85 mm
                </button>
                <button
                  type="button"
                  onClick={() => setCardSize('trading')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                    cardSize === 'trading'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  63 × 88 mm
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={includeBack}
                onChange={(e) => setIncludeBack(e.target.checked)}
                className="w-4 h-4 accent-sky-400 rounded"
              />
              <span>Incluir reverso con QR y autógrafo</span>
            </label>
          </div>
        </div>

        {/* Printable A4 Canvas Preview */}
        <div className="mt-6 bg-slate-950/60 p-4 rounded-2xl border border-white/10 overflow-x-auto">
          <div
            id="a4-print-sheet"
            className="mx-auto bg-white text-slate-900 p-6 rounded-xl shadow-xl"
            style={{ width: '100%', maxWidth: '794px', minHeight: '520px' }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-5">
              <div>
                <div className="font-display font-bold text-base text-slate-900">
                  Kromacard · Pliego Imprimible ({widthMm} × {heightMm} mm)
                </div>
                <div className="text-xs text-slate-500">
                  Recorta por la línea punteada y dobla o lamina a doble cara
                </div>
              </div>
              <span className="font-mono-num text-xs text-slate-500">300 DPI</span>
            </div>

            {isRendering ? (
              <div className="py-20 text-center text-sm text-slate-500">
                Preparando tarjetas en alta resolución con códigos QR...
              </div>
            ) : renderedPairs.length === 0 ? (
              <div className="py-20 text-center text-sm text-slate-500">
                Selecciona al menos una photocard arriba para armar tu hoja.
              </div>
            ) : (
              <div className="space-y-6">
                {renderedPairs.map((pair) => (
                  <div
                    key={pair.id}
                    className="flex flex-wrap items-center justify-center gap-4 pb-5 border-b border-dashed border-slate-300 last:border-b-0"
                  >
                    <div className="p-1.5 border border-dashed border-slate-400 rounded-xl">
                      <img
                        src={pair.frontUrl}
                        alt={`${pair.title} Anverso`}
                        style={{
                          width: `${widthMm * 3.1}px`,
                          height: `${heightMm * 3.1}px`,
                        }}
                        className="object-cover rounded-lg"
                      />
                      <div className="text-[10px] text-center text-slate-500 mt-1 font-mono-num">
                        ANVERSO · {pair.title}
                      </div>
                    </div>

                    {includeBack && pair.backUrl && (
                      <div className="p-1.5 border border-dashed border-slate-400 rounded-xl">
                        <img
                          src={pair.backUrl}
                          alt={`${pair.title} Reverso`}
                          style={{
                            width: `${widthMm * 3.1}px`,
                            height: `${heightMm * 3.1}px`,
                          }}
                          className="object-cover rounded-lg"
                        />
                        <div className="text-[10px] text-center text-slate-500 mt-1 font-mono-num">
                          REVERSO + QR ESCANEABLE
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-semibold text-slate-200"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={renderedPairs.length === 0 || isRendering || downloadingSheet}
            onClick={async () => {
              if (renderedPairs.length === 0) return;
              setDownloadingSheet(true);
              try {
                // Render A4 at ~200 DPI (1654 x 2339 px)
                const pxPerMm = 7.874;
                const sheetW = 1654;
                const cardW = Math.round(widthMm * pxPerMm);
                const cardH = Math.round(heightMm * pxPerMm);
                const padX = 90;
                const headerH = 140;
                const rowGap = 56;
                const rowH = cardH + 64;
                const rows = renderedPairs.length;
                const sheetH = Math.max(2339, headerH + rows * (rowH + rowGap) + 80);

                const canvas = document.createElement('canvas');
                canvas.width = sheetW;
                canvas.height = sheetH;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, sheetW, sheetH);

                ctx.fillStyle = '#0f172a';
                ctx.font = 'bold 34px sans-serif';
                ctx.fillText(`Kromacard · Pliego A4 Imprimible (${widthMm} x ${heightMm} mm)`, padX, 72);
                ctx.fillStyle = '#64748b';
                ctx.font = '20px sans-serif';
                ctx.fillText('Recorta por la línea punteada y lamina o dobla a doble cara (300 DPI ready)', padX, 108);

                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(padX, 128);
                ctx.lineTo(sheetW - padX, 128);
                ctx.stroke();

                for (let idx = 0; idx < renderedPairs.length; idx += 1) {
                  const pair = renderedPairs[idx];
                  const topY = headerH + 24 + idx * (rowH + rowGap);
                  const hasBack = includeBack && Boolean(pair.backUrl);
                  const pairGap = 54;
                  const totalPairW = hasBack ? cardW * 2 + pairGap : cardW;
                  const startX = Math.round((sheetW - totalPairW) / 2);

                  const drawSlot = async (url: string, x: number, caption: string) => {
                    const img = await loadImg(url);
                    ctx.save();
                    ctx.setLineDash([10, 8]);
                    ctx.strokeStyle = '#94a3b8';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(x - 10, topY - 10, cardW + 20, cardH + 20);
                    ctx.restore();
                    ctx.drawImage(img, x, topY, cardW, cardH);
                    ctx.fillStyle = '#475569';
                    ctx.font = '18px monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText(caption, x + cardW / 2, topY + cardH + 34);
                    ctx.textAlign = 'left';
                  };

                  await drawSlot(pair.frontUrl, startX, `ANVERSO · ${pair.title}`);
                  if (hasBack) {
                    await drawSlot(pair.backUrl, startX + cardW + pairGap, 'REVERSO + QR');
                  }
                }

                const a = document.createElement('a');
                a.href = canvas.toDataURL('image/png');
                a.download = `pliego-a4-kromacard-${widthMm}x${heightMm}mm.png`;
                a.click();
              } finally {
                setDownloadingSheet(false);
              }
            }}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-emerald-300" />
            <span>{downloadingSheet ? 'Generando PNG...' : 'Exportar Pliego PNG'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={renderedPairs.length === 0 || isRendering}
            className="min-h-[44px] px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Pliego A4 / Guardar PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
