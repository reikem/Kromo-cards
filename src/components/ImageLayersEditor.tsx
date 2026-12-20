import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Link2,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CardImageLayer,
  LayerBlendMode,
  LayerFadeDirection,
} from '../types/kromacard';
import { MAX_IMAGE_LAYERS } from '../utils/layerMasks';

interface ImageLayersEditorProps {
  layers: CardImageLayer[];
  basePhotoUrl: string;
  onChange: (next: CardImageLayer[]) => void;
  onNotifyToast: (msg: string) => void;
}

const FADE_OPTIONS: { id: LayerFadeDirection; label: string }[] = [
  { id: 'none', label: 'Sin desvanecer' },
  { id: 'bottom', label: 'Abajo' },
  { id: 'top', label: 'Arriba' },
  { id: 'left', label: 'Izquierda' },
  { id: 'right', label: 'Derecha' },
  { id: 'radial', label: 'Radial' },
];

const BLEND_OPTIONS: { id: LayerBlendMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'screen', label: 'Trama (Luz)' },
  { id: 'overlay', label: 'Superponer' },
  { id: 'lighten', label: 'Aclarar' },
  { id: 'soft-light', label: 'Luz suave' },
  { id: 'multiply', label: 'Multiplicar' },
];

function makeLayerId(): string {
  return `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultLayer(url: string, name: string, index: number): CardImageLayer {
  return {
    id: makeLayerId(),
    name: name.slice(0, 40) || `Capa ${index + 1}`,
    url,
    visible: true,
    x: 50,
    y: 48,
    scale: 1,
    rotation: 0,
    opacity: 100,
    blendMode: 'normal',
    fadeDirection: 'bottom',
    fadeStrength: 45,
    brightness: 100,
    contrast: 100,
    saturate: 100,
    blur: 0,
  };
}

function isValidLayerUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ImageLayersEditor: React.FC<ImageLayersEditorProps> = ({
  layers,
  basePhotoUrl,
  onChange,
  onNotifyToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(layers[0]?.id || null);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const selectedLayer =
    layers.find((l) => l.id === selectedId) || layers[layers.length - 1] || null;

  const remainingSlots = Math.max(0, MAX_IMAGE_LAYERS - layers.length);

  const updateLayer = (id: string, patch: Partial<CardImageLayer>) => {
    onChange(layers.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    if (remainingSlots <= 0) {
      onNotifyToast(`Máximo ${MAX_IMAGE_LAYERS} capas por fan card.`);
      e.target.value = '';
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setLoadingFiles(true);

    try {
      const readFile = (file: File): Promise<string> =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Error leyendo imagen'));
          reader.readAsDataURL(file);
        });

      const created: CardImageLayer[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await readFile(file);
        if (!isValidLayerUrl(dataUrl)) continue;
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        created.push(createDefaultLayer(dataUrl, cleanName || `Imagen ${layers.length + i + 1}`, layers.length + i));
      }

      if (created.length > 0) {
        const next = [...layers, ...created];
        onChange(next);
        setSelectedId(created[created.length - 1].id);
        onNotifyToast(
          created.length === 1
            ? `Capa "${created[0].name}" añadida.`
            : `${created.length} capas añadidas a tu fan card.`
        );
      } else {
        onNotifyToast('No se encontraron imágenes válidas (JPG, PNG, WebP o GIF).');
      }
    } catch {
      onNotifyToast('No se pudieron cargar una o más imágenes.');
    } finally {
      setLoadingFiles(false);
      e.target.value = '';
    }
  };

  const handleAddUrlLayer = () => {
    const trimmed = urlInput.trim();
    if (!isValidLayerUrl(trimmed)) {
      onNotifyToast('Ingresa una URL de imagen válida (https://...).');
      return;
    }
    if (remainingSlots <= 0) {
      onNotifyToast(`Máximo ${MAX_IMAGE_LAYERS} capas por fan card.`);
      return;
    }
    const created = createDefaultLayer(trimmed, `Capa ${layers.length + 1}`, layers.length);
    onChange([...layers, created]);
    setSelectedId(created.id);
    setUrlInput('');
    setShowUrlForm(false);
    onNotifyToast('Capa por URL añadida.');
  };

  const handleAddBaseAsLayer = () => {
    if (!basePhotoUrl || remainingSlots <= 0) {
      onNotifyToast(
        remainingSlots <= 0
          ? `Máximo ${MAX_IMAGE_LAYERS} capas por fan card.`
          : 'No hay foto principal cargada.'
      );
      return;
    }
    const created = createDefaultLayer(basePhotoUrl, 'Duplicado base', layers.length);
    onChange([...layers, created]);
    setSelectedId(created.id);
    onNotifyToast('Foto principal añadida como nueva capa editable.');
  };

  const handleMove = (id: string, dir: 'up' | 'down') => {
    const idx = layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    // In rendering order, later items appear on top ("Subir" = move toward end)
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= layers.length) return;
    const copy = [...layers];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    onChange(copy);
  };

  const handleDuplicate = (layer: CardImageLayer) => {
    if (remainingSlots <= 0) {
      onNotifyToast(`Máximo ${MAX_IMAGE_LAYERS} capas por fan card.`);
      return;
    }
    const copy: CardImageLayer = {
      ...layer,
      id: makeLayerId(),
      name: `${layer.name} (copia)`.slice(0, 40),
      x: Math.min(95, layer.x + 4),
      y: Math.min(95, layer.y + 4),
    };
    onChange([...layers, copy]);
    setSelectedId(copy.id);
  };

  const handleDelete = (id: string) => {
    const next = layers.filter((l) => l.id !== id);
    onChange(next);
    if (selectedId === id) {
      setSelectedId(next[next.length - 1]?.id || null);
    }
  };

  const handleResetLayer = (id: string) => {
    updateLayer(id, {
      x: 50,
      y: 48,
      scale: 1,
      rotation: 0,
      opacity: 100,
      blendMode: 'normal',
      fadeDirection: 'none',
      fadeStrength: 0,
      brightness: 100,
      contrast: 100,
      saturate: 100,
      blur: 0,
    });
  };

  // Show top-most layer first in stack list (Photoshop/Figma mental model)
  const displayOrder = [...layers].reverse();

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[#0B0D14] border border-white/10 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="font-display text-sm font-bold text-white">
              Compositor multi-imagen y capas ({layers.length}/{MAX_IMAGE_LAYERS})
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Sube 4 o más imágenes (retrato PNG, cristales, emblemas, efectos) para combinarlas con desvanecimiento, opacidad y modos de fusión como una carta de colección.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => void handleBatchUpload(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={loadingFiles || remainingSlots <= 0}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{loadingFiles ? 'Cargando...' : 'Subir varias imágenes'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUrlForm((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Link2 className="w-3.5 h-3.5 text-sky-300" />
            <span>Desde URL</span>
          </button>

          <button
            type="button"
            disabled={remainingSlots <= 0}
            onClick={handleAddBaseAsLayer}
            title="Añadir la foto principal como capa extra"
            className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors"
          >
            <ImagePlus className="w-3.5 h-3.5 text-emerald-300" />
            <span>Duplicar base</span>
          </button>
        </div>
      </div>

      {showUrlForm && (
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://ejemplo.com/imagen-recorte.png"
            aria-label="URL de imagen para nueva capa"
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#131622] border border-white/10 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={handleAddUrlLayer}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold shrink-0"
          >
            Añadir capa
          </button>
        </div>
      )}

      {layers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#131622]/60 px-4 py-6 text-center space-y-2">
          <p className="text-xs text-slate-300">
            Aún no has agregado capas adicionales. Puedes seleccionar 4 o más archivos a la vez desde tu dispositivo.
          </p>
          <p className="text-[11px] text-slate-400">
            Ejemplo recomendado: capa 1 efecto o fondo, capa 2 cristales en modo «Trama», capa 3 retrato desvanecido «Abajo», capa 4 escudo o logo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Layer stack list */}
          <div className="xl:col-span-5 space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {displayOrder.map((layer, displayIdx) => {
              const isSelected = selectedLayer?.id === layer.id;
              const isTop = displayIdx === 0;
              const isBottom = displayIdx === displayOrder.length - 1;
              return (
                <div
                  key={layer.id}
                  className={`p-2 rounded-xl border transition-colors flex items-center gap-2 ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400/60'
                      : 'bg-[#131622] border-white/10 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(layer.id)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <img
                      src={layer.url}
                      alt={layer.name}
                      referrerPolicy="no-referrer"
                      className={`w-10 h-10 rounded-lg object-cover border border-white/15 bg-slate-900 shrink-0 ${
                        layer.visible ? '' : 'opacity-40'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {layer.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate font-mono-num">
                        {layer.opacity}% · {layer.fadeDirection === 'none' ? 'sin fade' : `fade ${layer.fadeDirection}`}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                      aria-label={layer.visible ? 'Ocultar capa' : 'Mostrar capa'}
                      title={layer.visible ? 'Ocultar' : 'Mostrar'}
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={() => handleMove(layer.id, 'up')}
                      aria-label="Subir capa"
                      title="Subir capa"
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={() => handleMove(layer.id, 'down')}
                      aria-label="Bajar capa"
                      title="Bajar capa"
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected layer editing controls */}
          {selectedLayer && (
            <div className="xl:col-span-7 p-3.5 rounded-xl bg-[#131622] border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={selectedLayer.name}
                  maxLength={40}
                  onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                  aria-label="Nombre de la capa seleccionada"
                  className="flex-1 min-w-[140px] min-h-[36px] px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs font-semibold text-white"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDuplicate(selectedLayer)}
                    title="Duplicar capa"
                    aria-label="Duplicar capa"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-center"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetLayer(selectedLayer.id)}
                    title="Restablecer ajustes de capa"
                    aria-label="Restablecer ajustes de capa"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedLayer.id)}
                    title="Eliminar capa"
                    aria-label="Eliminar capa"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Fade (Desvanecer) & Blend mode */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  Desvanecer bordes y fusión
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {FADE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateLayer(selectedLayer.id, {
                          fadeDirection: opt.id,
                          fadeStrength:
                            opt.id === 'none'
                              ? 0
                              : selectedLayer.fadeStrength > 0
                                ? selectedLayer.fadeStrength
                                : 50,
                        })
                      }
                      className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                        selectedLayer.fadeDirection === opt.id
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-[#0B0D14] text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                  <label className="space-y-1">
                    <span className="flex justify-between text-slate-300">
                      <span>Intensidad de desvanecimiento</span>
                      <span className="font-mono-num">{selectedLayer.fadeStrength}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={selectedLayer.fadeDirection === 'none'}
                      value={selectedLayer.fadeStrength}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          fadeStrength: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-400 disabled:opacity-40"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-300 block">Modo de fusión</span>
                    <select
                      value={selectedLayer.blendMode}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          blendMode: e.target.value as LayerBlendMode,
                        })
                      }
                      className="w-full min-h-[34px] px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-white"
                    >
                      {BLEND_OPTIONS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Transform sliders */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Posición X</span>
                    <span className="font-mono-num">{selectedLayer.x}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.x}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { x: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Posición Y</span>
                    <span className="font-mono-num">{selectedLayer.y}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.y}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { y: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Escala</span>
                    <span className="font-mono-num">{Math.round(selectedLayer.scale * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={selectedLayer.scale}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { scale: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Rotación</span>
                    <span className="font-mono-num">{selectedLayer.rotation}°</span>
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedLayer.rotation}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="flex justify-between text-slate-300">
                    <span>Opacidad</span>
                    <span className="font-mono-num">{selectedLayer.opacity}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
              </div>

              {/* Per-layer color & blur adjustments */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1 border-t border-white/10">
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Brillo</span>
                    <span className="font-mono-num">{selectedLayer.brightness}%</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={180}
                    value={selectedLayer.brightness}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { brightness: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Contraste</span>
                    <span className="font-mono-num">{selectedLayer.contrast}%</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={180}
                    value={selectedLayer.contrast}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { contrast: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Saturación</span>
                    <span className="font-mono-num">{selectedLayer.saturate}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={220}
                    value={selectedLayer.saturate}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { saturate: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Desenfoque</span>
                    <span className="font-mono-num">{selectedLayer.blur}px</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={selectedLayer.blur}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { blur: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
