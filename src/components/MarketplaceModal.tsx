import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Download,
  Loader2,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AI3DAvatarSpec } from '../types/studio';
import { LiveAvatarPreview } from './LiveAvatarPreview';
import {
  buildShareLink,
  deleteSharedAvatar,
  listSharedAvatars,
  publishSharedAvatar,
  recordSharedAvatarImport,
  type GalleryPriceLabel,
  type SharedAvatarListing,
} from '../utils/sharedGallery';

interface MarketplaceModalProps {
  open: boolean;
  onClose: () => void;
  userId: string | null;
  creatorName: string;
  activeAvatar: AI3DAvatarSpec | null;
  onSignIn: () => void;
  onImportAvatar: (spec: AI3DAvatarSpec) => void;
}

const PRICE_OPTIONS: GalleryPriceLabel[] = ['Free', 'Pro', '$5', '$9', '$15', '$25'];

export function MarketplaceModal({
  open,
  onClose,
  userId,
  creatorName,
  activeAvatar,
  onSignIn,
  onImportAvatar,
}: MarketplaceModalProps) {
  const [listings, setListings] = useState<SharedAvatarListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [priceLabel, setPriceLabel] = useState<GalleryPriceLabel>('Free');
  const [publishing, setPublishing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadGallery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listSharedAvatars();
      setListings(items);
    } catch (err) {
      console.error('Could not load shared gallery:', err);
      setError('Could not load the community gallery right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadGallery();
    }
  }, [open, loadGallery]);

  if (!open) return null;

  const handleCopyShare = async (shareId: string) => {
    const url = buildShareLink(shareId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(shareId);
      setNotice('Share link copied to clipboard.');
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === shareId ? null : curr));
        setNotice(null);
      }, 2400);
    } catch {
      setNotice(url);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      onSignIn();
      return;
    }
    if (!activeAvatar) return;
    setPublishing(true);
    setError(null);
    try {
      const listing = await publishSharedAvatar(
        userId,
        creatorName,
        activeAvatar,
        description || activeAvatar.subtitle || 'Custom ShellCast 3D avatar spec',
        priceLabel
      );
      setListings((prev) => [listing, ...prev.filter((item) => item.id !== listing.id)]);
      setDescription('');
      await handleCopyShare(listing.id);
    } catch (err) {
      console.error('Publish failed:', err);
      setError('Could not publish this avatar. Make sure you are signed in with a verified Google account.');
    } finally {
      setPublishing(false);
    }
  };

  const handleUseListing = async (listing: SharedAvatarListing) => {
    onImportAvatar({
      ...listing.spec,
      id: `shared_${listing.id}_${Date.now().toString(36)}`,
      savedAt: Date.now(),
    });
    if (userId) {
      void recordSharedAvatarImport(listing.id).catch(() => {
        // non-blocking count update
      });
    }
    setListings((prev) =>
      prev.map((item) =>
        item.id === listing.id ? { ...item, downloads: item.downloads + 1 } : item
      )
    );
    onClose();
  };

  const handleDeleteListing = async (shareId: string) => {
    try {
      await deleteSharedAvatar(shareId);
      setListings((prev) => prev.filter((item) => item.id !== shareId));
    } catch (err) {
      console.error('Delete shared listing failed:', err);
      setError('Could not remove that listing.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-xl bg-[#0E121A] border border-white/10 flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Shared Avatar Gallery & Links
            </h2>
            <p className="text-xs text-slate-400">
              Publish shareable preview links for your AI avatars or load community looks into the Studio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            aria-label="Close gallery"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-6 space-y-6">
          <form
            onSubmit={handlePublish}
            className="rounded-xl bg-[#121722] border border-white/10 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-semibold text-white">
                  {activeAvatar
                    ? `Publish "${activeAvatar.name}" to Gallery`
                    : 'Generate or select an AI avatar to publish'}
                </span>
              </div>
              {activeAvatar && (
                <LiveAvatarPreview
                  spec={activeAvatar}
                  mode="snapshot"
                  width={220}
                  height={160}
                  className="w-16 h-12 rounded-lg border border-white/15 shrink-0"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={400}
                placeholder="Short description for creators browsing your avatar..."
                className="md:col-span-7 rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              <select
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value as GalleryPriceLabel)}
                className="md:col-span-2 rounded-lg bg-[#0B0E14] border border-white/10 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                {PRICE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={publishing || (Boolean(userId) && !activeAvatar)}
                className="md:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors"
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Publishing...
                  </>
                ) : userId ? (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    Publish & Copy Link
                  </>
                ) : (
                  'Sign In to Publish'
                )}
              </button>
            </div>
            {notice && <p className="text-[11px] text-emerald-300 break-all">{notice}</p>}
            {error && <p className="text-[11px] text-amber-300">{error}</p>}
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Community Listings
              </h3>
              <button
                type="button"
                onClick={() => void loadGallery()}
                className="text-[11px] text-slate-400 hover:text-amber-300 transition-colors"
              >
                Refresh
              </button>
            </div>

            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                Loading shared avatars...
              </div>
            ) : listings.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-[#0B0E14] p-8 text-center text-xs text-slate-400">
                No public avatars published yet. Publish your first AI avatar above to generate a shareable link.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {listings.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#121722] border border-white/10 p-4 flex flex-col gap-3"
                  >
                    <div className="h-36 rounded-lg border border-white/10 relative overflow-hidden">
                      <LiveAvatarPreview
                        spec={item.spec}
                        mode="snapshot"
                        width={360}
                        height={240}
                        className="w-full h-full"
                      />
                      <span className="absolute top-2 right-2 font-mono text-[10px] font-semibold text-slate-950 bg-amber-400 px-1.5 py-0.5 rounded">
                        {item.priceLabel}
                      </span>
                    </div>

                    <div className="space-y-1 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-white truncate">
                          {item.spec.name}
                        </h4>
                        {userId && item.ownerId === userId && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteListing(item.id)}
                            title="Delete listing"
                            className="text-slate-500 hover:text-red-300 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        by {item.creatorName} · {item.spec.headShape} · {item.downloads} imports
                      </p>
                      <p className="text-xs text-slate-300 line-clamp-2 pt-0.5">
                        {item.description || item.spec.subtitle}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleUseListing(item)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-2 py-1.5 text-[11px] font-semibold text-slate-950 transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyShare(item.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/8 hover:bg-white/12 border border-white/10 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition-colors"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3 h-3" />
                            Share
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
