import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Download,
  ExternalLink,
  FolderPlus,
  Globe,
  Heart,
  ImagePlus,
  Link2,
  Lock,
  Music,
  Paintbrush,
  Plus,
  Printer,
  QrCode,
  Save,
  Sparkles,
  Square,
  Ticket,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import type {
  Album,
  CollectorUser,
  CommunityCategory,
  ConcertBanner,
  CustomSticker,
  Photocard,
  VisibilityMode,
} from '../types/kromacard';
import { COMMUNITY_CATEGORIES, getCommunityCategoryLabel } from '../utils/frameShapes';
import { detectMusicPlatform, generateLinkQRDataUrl, normalizeExternalUrl } from '../utils/mediaLinks';
import { AUDIO_PRESETS, soundEngine } from '../utils/soundEngine';
import { BannerCanvasModal } from './BannerCanvasModal';
import { ImageSourceSection } from './ImageSourceSection';

type TicketThemeId = 'holo' | 'gold' | 'neon' | 'eclipse' | 'fireworks' | 'custom';

interface CustomConcertTicket {
  id: string;
  mode: 'design' | 'upload';
  tourName: string;
  artist: string;
  venue: string;
  dateTime: string;
  zone: string;
  access: string;
  seatOrRow: string;
  editionOrPrice: string;
  ticketCode: string;
  theme: TicketThemeId;
  primaryColor: string;
  secondaryColor: string;
  uploadedImageUrl?: string;
  createdAt: string;
}

const TICKET_THEMES: {
  id: TicketThemeId;
  label: string;
  gradient: string;
  c1: string;
  c2: string;
}[] = [
  {
    id: 'holo',
    label: 'Holo Estadio',
    gradient: 'linear-gradient(135deg, #0EA5E9 0%, #6366F1 45%, #EC4899 100%)',
    c1: '#0EA5E9',
    c2: '#EC4899',
  },
  {
    id: 'gold',
    label: 'Oro VIP 24K',
    gradient: 'linear-gradient(135deg, #78350F 0%, #F59E0B 45%, #FDE68A 75%, #B45309 100%)',
    c1: '#F59E0B',
    c2: '#78350F',
  },
  {
    id: 'neon',
    label: 'Neón Cyber',
    gradient: 'linear-gradient(135deg, #06B6D4 0%, #3B82F6 50%, #D946EF 100%)',
    c1: '#06B6D4',
    c2: '#D946EF',
  },
  {
    id: 'eclipse',
    label: 'Eclipse Negro',
    gradient: 'linear-gradient(135deg, #000000 0%, #111827 55%, #1E293B 100%)',
    c1: '#000000',
    c2: '#1E293B',
  },
  {
    id: 'fireworks',
    label: 'Gala Fuegos',
    gradient: 'linear-gradient(135deg, #090D1E 0%, #312E81 38%, #EC4899 72%, #F59E0B 100%)',
    c1: '#312E81',
    c2: '#EC4899',
  },
  {
    id: 'custom',
    label: 'Color Libre',
    gradient: '',
    c1: '#38BDF8',
    c2: '#E879F9',
  },
];

interface ConcertsViewProps {
  currentUser: CollectorUser;
  cards: Photocard[];
  albums: Album[];
  banners: ConcertBanner[];
  stickers?: CustomSticker[];
  autoOpenCanvas?: boolean;
  onClearAutoOpenCanvas?: () => void;
  onCreateAlbum: (album: Partial<Album>) => Promise<void>;
  onUpdateAlbumVisibility: (albumId: string, visibility: VisibilityMode) => Promise<void>;
  onCreateBanner: (banner: Partial<ConcertBanner>) => Promise<void>;
  onCreateCardFromBanner?: (draft: Partial<Photocard>) => void;
  onInspectCard: (card: Photocard) => void;
  onSelectAlbumFilter: (albumId: string) => void;
  onNotifyToast: (msg: string) => void;
}

export const ConcertsView: React.FC<ConcertsViewProps> = ({
  currentUser,
  cards,
  albums,
  banners,
  stickers = [],
  autoOpenCanvas = false,
  onClearAutoOpenCanvas,
  onCreateAlbum,
  onUpdateAlbumVisibility,
  onCreateBanner,
  onCreateCardFromBanner,
  onInspectCard,
  onSelectAlbumFilter,
  onNotifyToast,
}) => {
  const [ticketTilt, setTicketTilt] = useState({ x: 50, y: 50 });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [showAlbumForm, setShowAlbumForm] = useState(false);
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [showCanvasEditor, setShowCanvasEditor] = useState(false);

  useEffect(() => {
    if (autoOpenCanvas) {
      setShowCanvasEditor(true);
      onClearAutoOpenCanvas?.();
    }
  }, [autoOpenCanvas, onClearAutoOpenCanvas]);

  // Album Form State
  const [albTitle, setAlbTitle] = useState('');
  const [albDesc, setAlbDesc] = useState('');
  const [albLocation, setAlbLocation] = useState('');
  const [albCategory, setAlbCategory] = useState<Album['category']>('concert');
  const [albVisibility, setAlbVisibility] = useState<VisibilityMode>('public');

  // Banner (Cartel) Form State
  const [banTitle, setBanTitle] = useState('');
  const [banTour, setBanTour] = useState('');
  const [banVenue, setBanVenue] = useState('');
  const [banDate, setBanDate] = useState('');
  const [banStory, setBanStory] = useState('');
  const [banReaction, setBanReaction] = useState('');
  const [banSong, setBanSong] = useState('Luces en el Cielo (Acústico)');
  const [banPresetId, setBanPresetId] = useState('acoustic-stadium');
  const [banYoutubeUrl, setBanYoutubeUrl] = useState('');
  const [banMusicUrl, setBanMusicUrl] = useState('');
  const [createCardToo, setCreateCardToo] = useState(true);
  const [banPhoto, setBanPhoto] = useState('/src/assets/images/handmade_fan_banner_1795353654555.jpg');
  const [banCategory, setBanCategory] = useState<CommunityCategory>('eventos');
  const [banVisibility, setBanVisibility] = useState<VisibilityMode>('public');

  const concertCards = cards.filter((c) => c.concert?.enabled);
  const featuredCard = concertCards[0] || cards[0];

  // Custom Concert Ticket Studio State (Create or Upload + Print)
  const storageKey = `kromacard_custom_tickets_${currentUser.id}`;
  const [savedTickets, setSavedTickets] = useState<CustomConcertTicket[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomConcertTicket[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [ticketMode, setTicketMode] = useState<'design' | 'upload'>('design');
  const [tTour, setTTour] = useState('World Tour 2025 · Noche Final');
  const [tArtist, setTArtist] = useState('Artista Estelar');
  const [tVenue, setTVenue] = useState('Estadio Nacional');
  const [tDate, setTDate] = useState('15 Nov 2025 · 21:00');
  const [tZone, setTZone] = useState('Pista VIP Platino');
  const [tAccess, setTAccess] = useState('Puerta A · Norte');
  const [tSeat, setTSeat] = useState('Fila 02 · Asiento 14');
  const [tEdition, setTEdition] = useState('Pase Conmemorativo');
  const [tCode, setTCode] = useState(`KRM-${Math.floor(100000 + Math.random() * 899999)}`);
  const [tTheme, setTTheme] = useState<TicketThemeId>('holo');
  const [tColor1, setTColor1] = useState('#38BDF8');
  const [tColor2, setTColor2] = useState('#E879F9');
  const [tUploadedImage, setTUploadedImage] = useState('');
  const [ticketQrUrl, setTicketQrUrl] = useState('');
  const [printTicketModal, setPrintTicketModal] = useState<CustomConcertTicket | null>(null);
  const [printCopies, setPrintCopies] = useState<1 | 2 | 3>(2);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(savedTickets));
    } catch {
      // ignore storage errors
    }
  }, [savedTickets, storageKey]);

  useEffect(() => {
    let active = true;
    const payload = `KROMACARD-TICKET|${tCode}|${tTour}|${tArtist}|${tVenue}|${tDate}`;
    void generateLinkQRDataUrl(payload)
      .then((url) => {
        if (active) setTicketQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tCode, tTour, tArtist, tVenue, tDate]);

  const buildCurrentTicketDraft = (): CustomConcertTicket => ({
    id: `tkt-${Date.now()}`,
    mode: ticketMode,
    tourName: tTour.trim() || 'Concierto en Vivo',
    artist: tArtist.trim() || 'Artista',
    venue: tVenue.trim() || 'Estadio',
    dateTime: tDate.trim() || 'Hoy',
    zone: tZone.trim() || 'General',
    access: tAccess.trim() || 'Puerta Principal',
    seatOrRow: tSeat.trim() || 'Acceso Libre',
    editionOrPrice: tEdition.trim() || 'Edición Fan',
    ticketCode: tCode.trim() || `KRM-${Date.now().toString().slice(-6)}`,
    theme: tTheme,
    primaryColor: tColor1,
    secondaryColor: tColor2,
    uploadedImageUrl: ticketMode === 'upload' ? tUploadedImage : undefined,
    createdAt: new Date().toISOString(),
  });

  const getTicketGradient = (ticket: CustomConcertTicket) => {
    if (ticket.theme === 'custom') {
      return `linear-gradient(135deg, ${ticket.primaryColor}, ${ticket.secondaryColor})`;
    }
    return TICKET_THEMES.find((th) => th.id === ticket.theme)?.gradient || TICKET_THEMES[0].gradient;
  };

  const handleSaveCustomTicket = () => {
    if (ticketMode === 'upload' && !tUploadedImage) {
      onNotifyToast('Sube primero la imagen de tu diseño de ticket o cambia a "Diseñar Ticket".');
      return;
    }
    const created = buildCurrentTicketDraft();
    setSavedTickets((prev) => [created, ...prev]);
    setTCode(`KRM-${Math.floor(100000 + Math.random() * 899999)}`);
    onNotifyToast(`Ticket "${created.tourName}" guardado en tu colección.`);
  };

  const renderTicketPngDataUrl = async (ticket: CustomConcertTicket): Promise<string> => {
    const W = 1400;
    const H = 560;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    if (ticket.mode === 'upload' && ticket.uploadedImageUrl) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = ticket.uploadedImageUrl!;
        });
        ctx.fillStyle = '#0B0D14';
        ctx.fillRect(0, 0, W, H);
        const scale = Math.min(W / img.width, H / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        return canvas.toDataURL('image/png');
      } catch {
        // fallback to vector render below
      }
    }

    const themeSpec = TICKET_THEMES.find((t) => t.id === ticket.theme) || TICKET_THEMES[0];
    const c1 = ticket.theme === 'custom' ? ticket.primaryColor : themeSpec.c1;
    const c2 = ticket.theme === 'custom' ? ticket.secondaryColor : themeSpec.c2;

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(11, 13, 20, 0.72)';
    ctx.fillRect(24, 24, W - 48, H - 48);

    // Perforation divider line
    ctx.save();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(990, 24);
    ctx.lineTo(990, H - 24);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '700 22px Outfit, sans-serif';
    ctx.fillText(`KROMACARD CONCERT PASS  ·  ${ticket.editionOrPrice.toUpperCase()}`, 64, 88);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 50px Outfit, sans-serif';
    ctx.fillText(ticket.tourName.slice(0, 28), 64, 158, 880);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 30px Plus Jakarta Sans, sans-serif';
    ctx.fillText(ticket.artist.slice(0, 34), 64, 208, 880);

    const drawField = (label: string, val: string, fx: number, fy: number) => {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 18px Plus Jakarta Sans, sans-serif';
      ctx.fillText(label, fx, fy);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 25px Outfit, sans-serif';
      ctx.fillText(val.slice(0, 26), fx, fy + 34, 270);
    };

    drawField('RECINTO / ESTADIO', ticket.venue, 64, 290);
    drawField('FECHA Y HORA', ticket.dateTime, 380, 290);
    drawField('ZONA / SECTOR', ticket.zone, 690, 290);
    drawField('PUERTA / ACCESO', ticket.access, 64, 410);
    drawField('FILA / ASIENTO', ticket.seatOrRow, 380, 410);
    drawField('CÓDIGO', ticket.ticketCode, 690, 410);

    // Right stub QR & barcode
    try {
      const qrSrc = await generateLinkQRDataUrl(
        `KROMACARD-TICKET|${ticket.ticketCode}|${ticket.tourName}|${ticket.artist}`
      );
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = qrSrc;
      });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(1080, 90, 220, 220);
      ctx.drawImage(qrImg, 1094, 104, 192, 192);
    } catch {
      // skip
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(1045, 355, 290, 86);
    ctx.fillStyle = '#0F172A';
    let bx = 1068;
    const widths = [4, 2, 6, 3, 2, 5, 2, 4, 6, 2, 3, 5, 2, 4, 3, 6, 2, 4, 2, 5];
    widths.forEach((w, idx) => {
      if (idx % 2 === 0) ctx.fillRect(bx, 368, w * 2, 58);
      bx += w * 2 + 4;
    });

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 20px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ticket.ticketCode, 1190, 482);
    ctx.textAlign = 'left';

    return canvas.toDataURL('image/png');
  };

  const handleDownloadTicketPng = async (ticket: CustomConcertTicket) => {
    const url = await renderTicketPngDataUrl(ticket);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticket-${ticket.ticketCode.toLowerCase()}.png`;
    a.click();
    onNotifyToast('Ticket descargado en alta resolución PNG.');
  };

  const handleToggleAudio = (id: string, presetId: string, customUrl?: string) => {
    if (playingId === id) {
      soundEngine.stopSnippet();
      setPlayingId(null);
    } else {
      setPlayingId(id);
      soundEngine.playSnippet(presetId, customUrl, () => setPlayingId(null));
    }
  };

  const handleSaveAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!albTitle.trim()) return;
    await onCreateAlbum({
      title: albTitle.trim(),
      description: albDesc.trim() || 'Colección personalizada en Kromacard.',
      location: albLocation.trim() || 'Ubicación del recuerdo',
      category: albCategory,
      visibility: albVisibility,
      ownerId: currentUser.id,
      coverPhotoUrl: featuredCard?.photoUrl || '/src/assets/images/kpop_concert_crowd_1795353654618.jpg',
    });
    setAlbTitle('');
    setAlbDesc('');
    setAlbLocation('');
    setShowAlbumForm(false);
    onNotifyToast('Álbum personalizado creado.');
  };

  const buildBannerCardDraft = (b: {
    title: string;
    artistOrTour: string;
    venue: string;
    date: string;
    photoUrl: string;
    story: string;
    songTitle: string;
    audioPresetId: string;
    youtubeUrl?: string;
    musicLinkUrl?: string;
    visibility: VisibilityMode;
  }): Partial<Photocard> => ({
    title: b.title,
    subtitle: b.artistOrTour || 'Cartel Conmemorativo 3D',
    ratingOrBadge: '99',
    categoryLabel: 'CARTEL',
    countryFlag: '🎤',
    location: b.venue || 'Estadio / Evento',
    eventDate: b.date || new Date().toLocaleDateString('es-ES'),
    editionLabel: 'Cartel Edición 3D',
    photoUrl: b.photoUrl,
    frameStyle: 'holo',
    primaryColor: '#38BDF8',
    secondaryColor: '#E879F9',
    texture: 'holo-prism-shards',
    shineIntensity: 85,
    authorMessage: b.story,
    youtubeUrl: b.youtubeUrl,
    musicLinkUrl: b.musicLinkUrl,
    musicPlatformLabel: b.musicLinkUrl ? detectMusicPlatform(b.musicLinkUrl) : undefined,
    visibility: b.visibility,
    concert: {
      enabled: true,
      tourName: b.artistOrTour || 'Concierto o Evento',
      artist: b.artistOrTour || 'Evento en Vivo',
      zone: 'Cartel Fan / Evento',
      access: 'Acceso General',
      seatOrRow: b.venue || 'Grada',
      dateTime: b.date || '',
      ticketCode: `BNR-${Math.floor(1000 + Math.random() * 9000)}`,
      favoriteSong: b.songTitle || 'Canción Favorita',
      audioPresetId: b.audioPresetId || 'acoustic-stadium',
    },
  });

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTitle.trim()) return;
    const bannerPayload: Partial<ConcertBanner> = {
      title: banTitle.trim(),
      artistOrTour: banTour.trim() || 'Concierto / Evento',
      venue: banVenue.trim() || 'Estadio / Recinto',
      date: banDate.trim() || new Date().toLocaleDateString('es-ES'),
      photoUrl: banPhoto,
      story: banStory.trim() || 'Cartel hecho con cariño para celebrar este momento especial.',
      idolReaction: banReaction.trim() || '¡Momento inolvidable frente al escenario!',
      songTitle: banSong.trim() || 'Canción del Encore',
      audioPresetId: banPresetId,
      youtubeUrl: banYoutubeUrl.trim() || undefined,
      musicLinkUrl: banMusicUrl.trim() || undefined,
      category: banCategory,
      visibility: banVisibility,
      ownerId: currentUser.id,
      ownerName: currentUser.displayName,
    };
    await onCreateBanner(bannerPayload);
    const savedCopy = {
      title: bannerPayload.title!,
      artistOrTour: bannerPayload.artistOrTour!,
      venue: bannerPayload.venue!,
      date: bannerPayload.date!,
      photoUrl: bannerPayload.photoUrl!,
      story: bannerPayload.story!,
      songTitle: bannerPayload.songTitle!,
      audioPresetId: bannerPayload.audioPresetId!,
      youtubeUrl: bannerPayload.youtubeUrl,
      musicLinkUrl: bannerPayload.musicLinkUrl,
      visibility: bannerPayload.visibility!,
    };
    setBanTitle('');
    setBanTour('');
    setBanVenue('');
    setBanStory('');
    setBanReaction('');
    setBanYoutubeUrl('');
    setBanMusicUrl('');
    setShowBannerForm(false);
    if (createCardToo && onCreateCardFromBanner) {
      onCreateCardFromBanner(buildBannerCardDraft(savedCopy));
      onNotifyToast('Cartel guardado y abierto en Estudio 3D como Photocard.');
    } else {
      onNotifyToast('Tu cartel de concierto o evento ha sido guardado.');
    }
  };

  const visibilityLabel = (v: VisibilityMode) => {
    if (v === 'public') return 'Público';
    if (v === 'friends') return 'Solo Amigos';
    return 'Privado';
  };

  const visibilityIcon = (v: VisibilityMode) => {
    if (v === 'public') return <Globe className="w-3.5 h-3.5 text-sky-400" />;
    if (v === 'friends') return <Users className="w-3.5 h-3.5 text-fuchsia-400" />;
    return <Lock className="w-3.5 h-3.5 text-amber-400" />;
  };

  return (
    <div className="space-y-10">
      {/* 1. Active Holographic Ticket + Setlist Audio Moments */}
      {featuredCard?.concert?.enabled && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setTicketTilt({
                x: ((e.clientX - rect.left) / rect.width) * 100,
                y: ((e.clientY - rect.top) / rect.height) * 100,
              });
            }}
            className="lg:col-span-6 relative rounded-3xl overflow-hidden border border-white/15 bg-[#131622] p-6 flex flex-col justify-between shadow-xl"
          >
            <div
              className="absolute inset-0 pointer-events-none opacity-45 mix-blend-screen"
              style={{
                background: `radial-gradient(circle at ${ticketTilt.x}% ${ticketTilt.y}%, rgba(56,189,248,0.35), rgba(232,121,249,0.2) 35%, transparent 70%)`,
              }}
            />

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-sky-400">
                  Boleto Holográfico Activo · {featuredCard.concert.tourName}
                </div>
                <h2 className="font-display text-2xl md:text-3xl font-extrabold text-white mt-1">
                  {featuredCard.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onInspectCard(featuredCard)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white shrink-0"
              >
                Ver Card 3D
              </button>
            </div>

            <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-4 my-6 pt-5 border-t border-dashed border-white/15">
              <div>
                <div className="text-[11px] text-slate-400">Zona y Acceso</div>
                <div className="text-sm font-semibold text-white mt-0.5">{featuredCard.concert.zone}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Ubicación</div>
                <div className="text-sm font-semibold text-white mt-0.5">{featuredCard.concert.seatOrRow}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Fecha</div>
                <div className="text-sm font-semibold text-white mt-0.5">{featuredCard.eventDate}</div>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-4 pt-3 border-t border-white/10">
              <div className="font-mono-num text-xs text-slate-300">
                {featuredCard.concert.ticketCode}
              </div>
              {/* Stylised Barcode SVG */}
              <div className="flex items-center gap-[2px] h-7 px-2.5 rounded-lg bg-white/95">
                {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3].map((w, idx) => (
                  <span
                    key={idx}
                    className="h-4 bg-slate-900"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Favorite Setlist Moments */}
          <div className="lg:col-span-6 bg-[#131622] border border-white/10 rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-white mb-1">
                Momentos del Setlist y Audio en Vivo
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Escucha los fragmentos de canciones asociados a tus boletos y photocards.
              </p>
              <div className="space-y-3">
                {concertCards.slice(0, 3).map((c) => {
                  const isPlaying = playingId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-2xl bg-[#0B0D14] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleAudio(
                            c.id,
                            c.concert?.audioPresetId || 'acoustic-stadium',
                            c.concert?.customAudioUrl
                          )
                        }
                        className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isPlaying
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-white/10 text-sky-400 hover:bg-white/15'
                        }`}
                      >
                        {isPlaying ? <Square className="w-4 h-4" /> : <Volume2 className="w-5 h-5" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">
                          {c.concert?.favoriteSong}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {c.title} · {c.location}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectCard(c)}
                        className="text-xs font-semibold text-sky-400 hover:text-sky-300 shrink-0 px-2 py-1"
                      >
                        Abrir 3D
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 1B. Estudio de Tickets de Concierto (Crear o Subir Diseño e Imprimir) */}
      <section className="bg-[#131622] border border-white/10 rounded-3xl p-5 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Ticket className="w-4 h-4" />
              <span>Estudio de Tickets de Concierto</span>
            </div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white mt-0.5">
              Crea tu Ticket o Sube tu Propio Diseño e Imprime
            </h2>
            <p className="text-xs md:text-sm text-slate-400">
              Personaliza tu pase conmemorativo de gira o sube una imagen ya diseñada lista para exportar o imprimir en hoja A4.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090B0E] border border-white/[0.08] rounded-xl">
            <button
              type="button"
              onClick={() => setTicketMode('design')}
              className={`tactile-press min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                ticketMode === 'design'
                  ? 'bg-white text-neutral-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Crear Ticket</span>
            </button>
            <button
              type="button"
              onClick={() => setTicketMode('upload')}
              className={`tactile-press min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                ticketMode === 'upload'
                  ? 'bg-white text-neutral-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Subir Diseño</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Builder Controls */}
          <div className="lg:col-span-6 space-y-4">
            {ticketMode === 'upload' ? (
              <div className="space-y-3">
                <ImageSourceSection
                  title="Sube tu diseño de ticket (PNG, JPG o WebP)"
                  subtitle="Formato horizontal o entrada escaneada en alta resolución"
                  compact
                  onSelectImage={(dataUrl) => {
                    setTUploadedImage(dataUrl);
                    onNotifyToast('Diseño de ticket cargado y listo para imprimir.');
                  }}
                  onNotifyToast={onNotifyToast}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Nombre del Tour / Evento"
                    value={tTour}
                    onChange={(e) => setTTour(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Código de referencia"
                    value={tCode}
                    onChange={(e) => setTCode(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white font-mono-num"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Tour / Evento"
                    value={tTour}
                    onChange={(e) => setTTour(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Artista o Banda"
                    value={tArtist}
                    onChange={(e) => setTArtist(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Recinto / Estadio"
                    value={tVenue}
                    onChange={(e) => setTVenue(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Fecha y Hora"
                    value={tDate}
                    onChange={(e) => setTDate(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Zona / Sector"
                    value={tZone}
                    onChange={(e) => setTZone(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Puerta / Acceso"
                    value={tAccess}
                    onChange={(e) => setTAccess(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Fila / Asiento"
                    value={tSeat}
                    onChange={(e) => setTSeat(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Edición o Precio"
                    value={tEdition}
                    onChange={(e) => setTEdition(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-white"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-400">
                    Estilo del Ticket
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {TICKET_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setTTheme(th.id)}
                        className={`min-h-[36px] px-2 rounded-xl text-[10px] font-bold border transition-colors truncate ${
                          tTheme === th.id
                            ? 'bg-sky-500/20 border-sky-400 text-white'
                            : 'bg-[#0B0D14] border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                  {tTheme === 'custom' && (
                    <div className="flex items-center gap-3 pt-1 text-xs text-slate-300">
                      <label className="flex items-center gap-1.5">
                        <span>Color 1</span>
                        <input
                          type="color"
                          value={tColor1}
                          onChange={(e) => setTColor1(e.target.value)}
                          className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span>Color 2</span>
                        <input
                          type="color"
                          value={tColor2}
                          onChange={(e) => setTColor2(e.target.value)}
                          className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveCustomTicket}
                className="tactile-press min-h-[40px] px-4 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar ticket</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (ticketMode === 'upload' && !tUploadedImage) {
                    onNotifyToast('Sube primero tu diseño de ticket para imprimirlo.');
                    return;
                  }
                  setPrintTicketModal(buildCurrentTicketDraft());
                }}
                className="tactile-press min-h-[40px] px-4 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] text-white text-xs font-medium flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5 text-slate-300" />
                <span>Imprimir ticket</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadTicketPng(buildCurrentTicketDraft())}
                className="tactile-press min-h-[40px] px-4 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] text-slate-200 text-xs font-medium flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>Descargar PNG</span>
              </button>
            </div>
          </div>

          {/* Live Ticket Preview */}
          <div className="lg:col-span-6 space-y-3">
            <div className="text-xs font-semibold text-slate-400">
              Vista Previa del Ticket
            </div>
            {ticketMode === 'upload' ? (
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#0B0D14] min-h-[210px] flex flex-col items-center justify-center p-3">
                {tUploadedImage ? (
                  <img
                    src={tUploadedImage}
                    alt={tTour || 'Diseño de ticket subido'}
                    className="max-h-60 w-auto rounded-xl object-contain shadow-xl"
                  />
                ) : (
                  <div className="py-12 text-center space-y-1.5 text-xs text-slate-400">
                    <ImagePlus className="w-8 h-8 text-amber-300 mx-auto" />
                    <div>Sube tu diseño de ticket para verlo listo para imprimir.</div>
                  </div>
                )}
              </div>
            ) : (
              <div
                className="relative rounded-2xl p-1.5 shadow-2xl overflow-hidden"
                style={{
                  background: getTicketGradient(buildCurrentTicketDraft()),
                }}
              >
                <div className="rounded-xl bg-[#0B0D14]/80 backdrop-blur-sm p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-8 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-300">
                      <span>Kromacard Pass · {tEdition}</span>
                      <span className="font-mono-num text-amber-300">{tCode}</span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight">
                        {tTour}
                      </h3>
                      <p className="text-xs text-slate-300 mt-0.5">{tArtist}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-dashed border-white/15 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400">Recinto</div>
                        <div className="font-semibold text-white truncate">{tVenue}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Fecha</div>
                        <div className="font-semibold text-white truncate">{tDate}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Zona · Puerta</div>
                        <div className="font-semibold text-white truncate">
                          {tZone} · {tAccess}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Ubicación</div>
                        <div className="font-semibold text-white truncate">{tSeat}</div>
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-4 sm:border-l sm:border-dashed sm:border-white/20 sm:pl-4 flex flex-col items-center justify-center gap-2">
                    <div className="w-20 h-20 rounded-xl bg-white p-1.5 flex items-center justify-center">
                      {ticketQrUrl ? (
                        <img
                          src={ticketQrUrl}
                          alt={`QR ${tCode}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <QrCode className="w-10 h-10 text-slate-900" />
                      )}
                    </div>
                    <div className="flex items-center gap-[2px] h-6 px-2 rounded bg-white/95">
                      {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2].map((w, idx) => (
                        <span key={idx} className="h-3.5 bg-slate-900" style={{ width: `${w}px` }} />
                      ))}
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-300">{tCode}</span>
                  </div>
                </div>
              </div>
            )}

            {savedTickets.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-slate-300">
                  Tus Tickets Guardados ({savedTickets.length})
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {savedTickets.map((tk) => (
                    <div
                      key={tk.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0B0D14] border border-white/10"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{tk.tourName}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {tk.mode === 'upload'
                            ? `Diseño subido · ${tk.ticketCode}`
                            : `${tk.venue} · ${tk.zone} · ${tk.ticketCode}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPrintTicketModal(tk)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Imprimir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadTicketPng(tk)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>PNG</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSavedTickets((prev) => prev.filter((item) => item.id !== tk.id))
                          }
                          aria-label={`Eliminar ${tk.tourName}`}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Álbumes Personalizados con Visibilidad */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white">
              Álbumes Personalizados
            </h2>
            <p className="text-xs md:text-sm text-slate-400">
              Organiza tus giras, colecciones deportivas o recuerdos familiares y controla quién puede ver cada álbum.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAlbumForm((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center gap-2"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Nuevo Álbum</span>
          </button>
        </div>

        {showAlbumForm && (
          <form
            onSubmit={handleSaveAlbum}
            className="bg-[#131622] border border-sky-400/30 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5"
          >
            <input
              type="text"
              required
              placeholder="Nombre del álbum (ej. Gira Verano 2025)"
              value={albTitle}
              onChange={(e) => setAlbTitle(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Ciudad o Estadio"
              value={albLocation}
              onChange={(e) => setAlbLocation(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Descripción breve"
              value={albDesc}
              onChange={(e) => setAlbDesc(e.target.value)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white md:col-span-2"
            />
            <select
              value={albCategory}
              onChange={(e) => setAlbCategory(e.target.value as Album['category'])}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            >
              <option value="concert">Concierto / Tour</option>
              <option value="idol">Ídolos / K-Pop</option>
              <option value="sports">Deportes / Fútbol</option>
              <option value="family">Familia y Amigos</option>
            </select>
            <select
              value={albVisibility}
              onChange={(e) => setAlbVisibility(e.target.value as VisibilityMode)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            >
              <option value="public">Visibilidad: Público</option>
              <option value="friends">Visibilidad: Solo Amigos</option>
              <option value="private">Visibilidad: Privado</option>
            </select>
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAlbumForm(false)}
                className="min-h-[42px] px-4 rounded-xl bg-white/5 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold"
              >
                Crear Álbum
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {albums.map((alb) => {
            const count = cards.filter((c) => c.albumId === alb.id).length;
            const isOwner = alb.ownerId === currentUser.id;
            return (
              <div
                key={alb.id}
                className="bg-[#131622] border border-white/10 rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-40 bg-slate-900 overflow-hidden">
                    <img
                      src={alb.coverPhotoUrl}
                      alt={alb.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#131622] via-black/25 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-white truncate">
                        {alb.title}
                      </h3>
                      <span className="font-mono-num text-xs text-slate-200 shrink-0">
                        {count} {count === 1 ? 'card' : 'cards'}
                      </span>
                    </div>
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-xs text-slate-400">
                      {alb.location} · {alb.dateLabel}
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2">{alb.description}</p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  {isOwner ? (
                    <select
                      value={alb.visibility}
                      onChange={(e) =>
                        onUpdateAlbumVisibility(alb.id, e.target.value as VisibilityMode)
                      }
                      aria-label="Cambiar visibilidad del álbum"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-slate-200"
                    >
                      <option value="public">Público</option>
                      <option value="friends">Solo Amigos</option>
                      <option value="private">Privado</option>
                    </select>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs text-slate-300">
                      {visibilityIcon(alb.visibility)}
                      <span>{visibilityLabel(alb.visibility)}</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectAlbumFilter(alb.id)}
                    className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                  >
                    Abrir Álbum
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Carteles y Pancartas de Conciertos y Eventos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-white">
              Carteles y Pancartas de Conciertos y Eventos
            </h2>
            <p className="text-xs md:text-sm text-slate-400">
              Diseña carteles en el lienzo, sube fotos de tus pancartas y conviértelos en tu propia Photocard 3D con stickers, láminas HD, YouTube y QR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCanvasEditor(true)}
              className="tactile-press min-h-[42px] px-4 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold flex items-center gap-2"
            >
              <Paintbrush className="w-4 h-4" />
              <span>Crear Cartel en Lienzo</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBannerForm((v) => !v)}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-2"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>Subir Foto de Cartel</span>
            </button>
          </div>
        </div>

        {showBannerForm && (
          <form
            onSubmit={handleSaveBanner}
            className="bg-[#131622] border border-fuchsia-400/30 rounded-3xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <input
                type="text"
                required
                placeholder="Mensaje o título de tu cartel (ej. ¡Gracias por esta noche!)"
                value={banTitle}
                onChange={(e) => setBanTitle(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Concierto, Artista o Evento (ej. Halloween Fest, Gira 2025)"
                value={banTour}
                onChange={(e) => setBanTour(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Estadio, Salón o Recinto"
                value={banVenue}
                onChange={(e) => setBanVenue(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Fecha del concierto o evento"
                value={banDate}
                onChange={(e) => setBanDate(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
              />
            </div>

            <ImageSourceSection
              title="Subir foto de tu cartel o pancarta hecha a mano"
              subtitle="Archivo local o Google Drive"
              compact
              onSelectImage={(dataUrl) => {
                setBanPhoto(dataUrl);
                onNotifyToast('Foto del cartel cargada.');
              }}
              onNotifyToast={onNotifyToast}
            />

            <textarea
              rows={2}
              placeholder="Cuenta la historia de tu cartel o del evento..."
              value={banStory}
              onChange={(e) => setBanStory(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              placeholder="¿Cuál fue la reacción de tu ídolo o del público?"
              value={banReaction}
              onChange={(e) => setBanReaction(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0D14] border border-white/10 text-sm text-white"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="url"
                placeholder="Link de YouTube del momento (opcional)"
                value={banYoutubeUrl}
                onChange={(e) => setBanYoutubeUrl(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              />
              <input
                type="url"
                placeholder="Link de Spotify u otra plataforma musical (opcional)"
                value={banMusicUrl}
                onChange={(e) => setBanMusicUrl(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Canción asociada"
                value={banSong}
                onChange={(e) => setBanSong(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              />
              <select
                value={banPresetId}
                onChange={(e) => setBanPresetId(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              >
                {AUDIO_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <select
                value={banCategory}
                onChange={(e) => setBanCategory(e.target.value as CommunityCategory)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              >
                {COMMUNITY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={banVisibility}
                onChange={(e) => setBanVisibility(e.target.value as VisibilityMode)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-white"
              >
                <option value="public">Público</option>
                <option value="friends">Solo Amigos</option>
                <option value="private">Privado</option>
              </select>
            </div>

            {onCreateCardFromBanner && (
              <label className="flex items-center gap-2.5 text-xs text-sky-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createCardToo}
                  onChange={(e) => setCreateCardToo(e.target.checked)}
                  className="w-4 h-4 accent-sky-400"
                />
                <span>
                  Abrir también como Photocard 3D en el Estudio (con láminas holográficas, stickers, QR y YouTube)
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBannerForm(false)}
                className="min-h-[42px] px-4 rounded-xl bg-white/5 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-fuchsia-400 text-slate-950 text-xs font-bold"
              >
                Guardar Cartel
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {banners.map((ban) => {
            const isPlaying = playingId === ban.id;
            return (
              <article
                key={ban.id}
                className="bg-[#131622] border border-white/10 rounded-3xl overflow-hidden flex flex-col"
              >
                <div className="relative h-60 bg-slate-900">
                  <img
                    src={ban.photoUrl}
                    alt={ban.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#131622] via-black/25 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5">
                    <div className="text-xs text-fuchsia-300 font-semibold">
                      {ban.artistOrTour} · {getCommunityCategoryLabel(ban.category)}
                    </div>
                    <h3 className="font-display text-xl font-bold text-white mt-0.5">
                      {ban.title}
                    </h3>
                    <div className="text-xs text-slate-300 mt-0.5">
                      {ban.venue} · {ban.date} · Por {ban.ownerName}
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <p className="text-sm text-slate-200 leading-relaxed">{ban.story}</p>
                    <div className="p-3 rounded-xl bg-[#0B0D14] border border-white/10 text-xs text-amber-200">
                      <span className="font-semibold text-amber-400">Reacción vivida: </span>
                      {ban.idolReaction}
                    </div>

                    {(ban.youtubeUrl || ban.musicLinkUrl) && (
                      <div className="flex flex-wrap gap-2">
                        {ban.youtubeUrl && (
                          <a
                            href={normalizeExternalUrl(ban.youtubeUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Youtube className="w-3.5 h-3.5" />
                            <span>Ver en YouTube</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {ban.musicLinkUrl && (
                          <a
                            href={normalizeExternalUrl(ban.musicLinkUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>{detectMusicPlatform(ban.musicLinkUrl)}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(ban.id, ban.audioPresetId)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                        isPlaying
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/10 hover:bg-white/15 text-sky-300'
                      }`}
                    >
                      {isPlaying ? <Disc3 className="w-4 h-4 animate-spin" /> : <Music className="w-4 h-4" />}
                      <span className="truncate max-w-[150px]">{ban.songTitle}</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {onCreateCardFromBanner && (
                        <button
                          type="button"
                          onClick={() => onCreateCardFromBanner(buildBannerCardDraft(ban))}
                          className="tactile-press min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Photocard 3D</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const a = document.createElement('a');
                          a.href = ban.photoUrl;
                          a.download = `${ban.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-') || 'cartel'}.png`;
                          a.click();
                          onNotifyToast('Cartel descargado para compartir.');
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-200 flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-400" />
                        <span>PNG</span>
                      </button>
                      <span className="flex items-center gap-1 text-xs text-slate-400 font-mono-num">
                        <Heart className="w-3.5 h-3.5 text-rose-400" />
                        <span>{ban.likes}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {showCanvasEditor && (
        <BannerCanvasModal
          currentUser={currentUser}
          stickers={stickers}
          onClose={() => setShowCanvasEditor(false)}
          onSaveBanner={onCreateBanner}
          onConvertToCard={onCreateCardFromBanner}
          onNotifyToast={onNotifyToast}
        />
      )}

      {printTicketModal && (
        <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-md overflow-y-auto p-4 md:p-8 flex items-start md:items-center justify-center">
          <div className="w-full max-w-4xl bg-[#131622] border border-white/15 rounded-3xl p-5 md:p-6 space-y-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Imprimir Ticket de Concierto (Hoja A4)
                </h3>
                <p className="text-xs text-slate-400">
                  Ajusta cuántas copias por hoja deseas imprimir o descarga el diseño en PNG.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {([1, 2, 3] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setPrintCopies(cnt)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border ${
                      printCopies === cnt
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-white/5 text-slate-200 border-white/10'
                    }`}
                  >
                    {cnt} {cnt === 1 ? 'ticket' : 'tickets'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                    onNotifyToast('Abriendo diálogo de impresión para tu ticket.');
                  }}
                  className="tactile-press min-h-[38px] px-4 rounded-xl bg-white hover:bg-neutral-200 text-neutral-950 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir Ahora</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintTicketModal(null)}
                  aria-label="Cerrar impresión de ticket"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              id="concert-ticket-print-sheet"
              className="bg-white text-slate-900 rounded-2xl p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 text-xs text-slate-500">
                <span className="font-bold text-slate-800">KROMACARD · TICKET IMPRIMIBLE A4</span>
                <span className="font-mono-num">{printTicketModal.ticketCode}</span>
              </div>

              <div className="space-y-4">
                {Array.from({ length: printCopies }).map((_, copyIdx) => (
                  <div
                    key={copyIdx}
                    className="border-2 border-dashed border-slate-300 rounded-2xl p-3"
                  >
                    {printTicketModal.mode === 'upload' && printTicketModal.uploadedImageUrl ? (
                      <img
                        src={printTicketModal.uploadedImageUrl}
                        alt={printTicketModal.tourName}
                        className="w-full max-h-[260px] object-contain rounded-xl mx-auto"
                      />
                    ) : (
                      <div
                        className="rounded-xl p-1"
                        style={{ background: getTicketGradient(printTicketModal) }}
                      >
                        <div className="rounded-lg bg-slate-950 text-white p-4 grid grid-cols-12 gap-3 items-center">
                          <div className="col-span-9 space-y-1.5">
                            <div className="text-xs font-semibold text-sky-300">
                              Kromacard Pass · {printTicketModal.editionOrPrice}
                            </div>
                            <div className="font-display text-xl font-extrabold">
                              {printTicketModal.tourName}
                            </div>
                            <div className="text-xs text-slate-300">{printTicketModal.artist}</div>
                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-[11px]">
                              <div>
                                <div className="text-slate-400">Recinto</div>
                                <div className="font-semibold truncate">{printTicketModal.venue}</div>
                              </div>
                              <div>
                                <div className="text-slate-400">Fecha</div>
                                <div className="font-semibold truncate">{printTicketModal.dateTime}</div>
                              </div>
                              <div>
                                <div className="text-slate-400">Zona · Asiento</div>
                                <div className="font-semibold truncate">
                                  {printTicketModal.zone} · {printTicketModal.seatOrRow}
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="col-span-3 border-l border-dashed border-white/25 pl-3 flex flex-col items-center gap-1">
                            {ticketQrUrl && (
                              <img
                                src={ticketQrUrl}
                                alt="QR"
                                className="w-16 h-16 bg-white p-1 rounded-lg"
                              />
                            )}
                            <span className="font-mono-num text-[9px] text-slate-300">
                              {printTicketModal.ticketCode}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
