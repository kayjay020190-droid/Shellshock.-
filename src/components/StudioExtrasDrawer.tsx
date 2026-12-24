import { useState } from 'react';
import {
  BookmarkPlus,
  Cloud,
  ImagePlus,
  Keyboard,
  Play,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import type { AccessoriesState, DemoMood } from '../types/studio';
import type { SoundboardId } from '../engine/audioEngine';
import type { CloudScenePreset } from '../utils/cloudAvatars';
import { sanitizeSvg } from '../utils/svgLayers';

export type OverlayCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center';

export interface CustomPropOverlay {
  id: string;
  name: string;
  src: string;
  corner: OverlayCorner;
  scale: number;
  opacity: number;
  visible: boolean;
}

export interface ExpressionMacro {
  id: string;
  label: string;
  hotkey: string;
  mood: DemoMood;
  accessories: Partial<AccessoriesState>;
  soundId?: SoundboardId;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  corner: Exclude<OverlayCorner, 'top-center'>;
  opacity: number;
}

export const DEFAULT_EXPRESSION_MACROS: ExpressionMacro[] = [
  {
    id: 'macro-rage',
    label: 'Rage Burst',
    hotkey: '7',
    mood: 'hyped',
    accessories: { rageMode: true, sweatDrops: false, shades: false },
  },
  {
    id: 'macro-shock',
    label: 'Shocked',
    hotkey: '8',
    mood: 'shocked',
    accessories: { sweatDrops: true, rageMode: false },
  },
  {
    id: 'macro-cool',
    label: 'Deal With It',
    hotkey: '9',
    mood: 'squinting',
    accessories: { shades: true, rageMode: false, sweatDrops: false },
  },
  {
    id: 'macro-gear',
    label: 'Stream Ready',
    hotkey: '0',
    mood: 'chatting',
    accessories: { headset: true, helmet: true, cowboyHat: false },
  },
  {
    id: 'macro-reset',
    label: 'Clear FX',
    hotkey: '-',
    mood: 'chatting',
    accessories: {
      helmet: false,
      headset: false,
      shades: false,
      cowboyHat: false,
      rageMode: false,
      sweatDrops: false,
    },
  },
];

export const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: 'ShellCast Studio',
  corner: 'bottom-right',
  opacity: 0.72,
};

type DrawerTab = 'presets' | 'macros' | 'props' | 'watermark';

interface StudioExtrasDrawerProps {
  open: boolean;
  initialTab?: DrawerTab;
  onClose: () => void;
  isSignedIn: boolean;
  onSignIn: () => void;
  presets: CloudScenePreset[];
  presetsBusy: boolean;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: CloudScenePreset) => void;
  onDeletePreset: (id: string) => void;
  macros: ExpressionMacro[];
  onTriggerMacro: (macro: ExpressionMacro) => void;
  onAddMacro: (macro: ExpressionMacro) => void;
  onDeleteMacro: (id: string) => void;
  customProps: CustomPropOverlay[];
  onAddCustomProp: (prop: CustomPropOverlay) => void;
  onUpdateCustomProp: (id: string, patch: Partial<CustomPropOverlay>) => void;
  onDeleteCustomProp: (id: string) => void;
  watermark: WatermarkConfig;
  onChangeWatermark: (next: WatermarkConfig) => void;
}

const CORNERS: { value: OverlayCorner; label: string }[] = [
  { value: 'top-left', label: 'Top Left' },
  { value: 'top-center', label: 'Top Center' },
  { value: 'top-right', label: 'Top Right' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-right', label: 'Bottom Right' },
];

export function StudioExtrasDrawer({
  open,
  initialTab = 'presets',
  onClose,
  isSignedIn,
  onSignIn,
  presets,
  presetsBusy,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  macros,
  onTriggerMacro,
  onAddMacro,
  onDeleteMacro,
  customProps,
  onAddCustomProp,
  onUpdateCustomProp,
  onDeleteCustomProp,
  watermark,
  onChangeWatermark,
}: StudioExtrasDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [presetName, setPresetName] = useState('');
  const [propError, setPropError] = useState<string | null>(null);
  const [newMacroLabel, setNewMacroLabel] = useState('');
  const [newMacroKey, setNewMacroKey] = useState('');
  const [newMacroMood, setNewMacroMood] = useState<DemoMood>('hyped');
  const [newMacroRage, setNewMacroRage] = useState(false);
  const [newMacroShades, setNewMacroShades] = useState(false);
  const [newMacroSweat, setNewMacroSweat] = useState(false);

  if (!open) return null;

  const handlePropUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPropError(null);
    if (file.size > 2_500_000) {
      setPropError('Please choose a prop image under 2.5 MB.');
      return;
    }
    const lower = file.name.toLowerCase();
    const label = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Custom Prop';

    try {
      let src = '';
      if (lower.endsWith('.svg') || file.type === 'image/svg+xml') {
        const cleaned = sanitizeSvg(await file.text());
        src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
      } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
        src = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed')));
          reader.onerror = () => reject(new Error('Could not read file.'));
          reader.readAsDataURL(file);
        });
      } else {
        setPropError('Upload a PNG, WebP, GIF, JPG, or SVG prop image.');
        return;
      }

      onAddCustomProp({
        id: `prop_${Date.now()}`,
        name: label,
        src,
        corner: 'top-right',
        scale: 1,
        opacity: 1,
        visible: true,
      });
    } catch {
      setPropError('Could not load that prop file.');
    }
  };

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  const handleAddMacroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newMacroLabel.trim();
    const hotkey = newMacroKey.trim().slice(0, 1);
    if (!label || !hotkey) return;
    onAddMacro({
      id: `macro_${Date.now()}`,
      label,
      hotkey,
      mood: newMacroMood,
      accessories: {
        rageMode: newMacroRage,
        shades: newMacroShades,
        sweatDrops: newMacroSweat,
      },
    });
    setNewMacroLabel('');
    setNewMacroKey('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
      <div className="w-full max-w-md h-full bg-[#0E121A] border-l border-white/10 flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Studio Extras</h2>
            <p className="text-[11px] text-slate-400">
              Presets, macros, custom props, and watermark overlay
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            aria-label="Close Studio Extras"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 border-b border-white/10 flex items-center gap-1 text-xs">
          {(
            [
              { id: 'presets', label: 'Presets', icon: Cloud },
              { id: 'macros', label: 'Macros', icon: Keyboard },
              { id: 'props', label: 'Props', icon: ImagePlus },
              { id: 'watermark', label: 'Watermark', icon: Stamp },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors ${
                tab === id
                  ? 'border-amber-500 text-amber-300 font-medium'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-5">
          {tab === 'presets' && (
            <div className="space-y-4">
              <form onSubmit={handleSavePresetSubmit} className="space-y-2.5">
                <label className="block text-xs font-medium text-slate-200">
                  Save current stage as scene preset
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="e.g. Chroma Boss Cam"
                    maxLength={80}
                    className="flex-1 rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={presetsBusy || !presetName.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="inline-flex items-center gap-1.5 text-[11px] text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    Sign in with Google to sync presets across devices (saves locally now)
                  </button>
                )}
              </form>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Saved Scene Presets</span>
                  <span className="font-mono-tabular">{presets.length}</span>
                </div>
                {presets.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-lg bg-[#0B0E14] border border-white/8 p-4">
                    No saved presets yet. Save your active rig, background, cutout mode, and voice FX above.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {presets.map((preset) => (
                      <div
                        key={preset.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0B0E14] border border-white/10 p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onApplyPreset(preset)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-xs font-semibold text-white truncate">{preset.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {preset.rigMode} · {preset.backgroundMode} · FX: {preset.voiceFx}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(preset.id)}
                          title="Delete preset"
                          className="p-1.5 text-slate-500 hover:text-red-300 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'macros' && (
            <div className="space-y-5">
              <p className="text-xs text-slate-400 leading-relaxed">
                Press the mapped hotkey anytime outside text inputs (existing 1–6 props stay unchanged) or click a macro to trigger it live.
              </p>

              <div className="space-y-2">
                {macros.map((macro) => (
                  <div
                    key={macro.id}
                    className="flex items-center gap-2 rounded-lg bg-[#0B0E14] border border-white/10 p-2.5"
                  >
                    <span className="w-7 h-7 rounded bg-white/5 border border-white/10 font-mono text-xs text-amber-400 flex items-center justify-center shrink-0">
                      {macro.hotkey}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{macro.label}</div>
                      <div className="text-[11px] text-slate-400 capitalize truncate">
                        Mood: {macro.mood}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTriggerMacro(macro)}
                      className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition-colors shrink-0"
                    >
                      <Play className="w-3 h-3" />
                      Run
                    </button>
                    {!macro.id.startsWith('macro-rage') &&
                      !macro.id.startsWith('macro-shock') &&
                      !macro.id.startsWith('macro-cool') &&
                      !macro.id.startsWith('macro-gear') &&
                      !macro.id.startsWith('macro-reset') && (
                        <button
                          type="button"
                          onClick={() => onDeleteMacro(macro.id)}
                          className="p-1 text-slate-500 hover:text-red-300 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddMacroSubmit} className="space-y-3 pt-3 border-t border-white/10">
                <div className="text-xs font-medium text-slate-200">Create custom macro</div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newMacroLabel}
                    onChange={(e) => setNewMacroLabel(e.target.value)}
                    placeholder="Macro name"
                    className="col-span-2 rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    value={newMacroKey}
                    onChange={(e) => setNewMacroKey(e.target.value)}
                    placeholder="Key (e.g. X)"
                    maxLength={1}
                    className="rounded-lg bg-[#0B0E14] border border-white/10 px-2.5 py-1.5 text-xs font-mono text-center text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <select
                  value={newMacroMood}
                  onChange={(e) => setNewMacroMood(e.target.value as DemoMood)}
                  className="w-full rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="chatting">Mood: Chatting</option>
                  <option value="hyped">Mood: Hyped</option>
                  <option value="shocked">Mood: Shocked</option>
                  <option value="squinting">Mood: Squinting</option>
                </select>
                <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newMacroRage}
                      onChange={(e) => setNewMacroRage(e.target.checked)}
                    />
                    Rage FX
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newMacroShades}
                      onChange={(e) => setNewMacroShades(e.target.checked)}
                    />
                    Shades
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newMacroSweat}
                      onChange={(e) => setNewMacroSweat(e.target.checked)}
                    />
                    Sweat
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={!newMacroLabel.trim() || !newMacroKey.trim()}
                  className="w-full rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 py-2 text-xs font-semibold text-white transition-colors"
                >
                  Add Macro
                </button>
              </form>
            </div>
          )}

          {tab === 'props' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Upload custom PNG, WebP, GIF, JPG, or SVG overlay props (channel badges, frames, hats, stickers) to float on top of your stage.
              </p>

              <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-2.5 text-xs font-semibold text-slate-950 cursor-pointer transition-colors">
                <ImagePlus className="w-4 h-4" />
                Upload Custom Prop Overlay
                <input
                  type="file"
                  accept="image/*,.svg"
                  onChange={handlePropUpload}
                  className="hidden"
                />
              </label>

              {propError && <p className="text-xs text-amber-300">{propError}</p>}

              {customProps.length === 0 ? (
                <p className="text-xs text-slate-500 rounded-lg bg-[#0B0E14] border border-white/8 p-4">
                  No custom overlay props yet. Uploaded props save locally in your browser.
                </p>
              ) : (
                <div className="space-y-3">
                  {customProps.map((prop) => (
                    <div
                      key={prop.id}
                      className="rounded-lg bg-[#0B0E14] border border-white/10 p-3 space-y-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={prop.src}
                          alt={prop.name}
                          className="w-9 h-9 rounded object-contain bg-black/40 border border-white/10 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{prop.name}</div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                            <input
                              type="checkbox"
                              checked={prop.visible}
                              onChange={(e) => onUpdateCustomProp(prop.id, { visible: e.target.checked })}
                            />
                            Visible on stage
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomProp(prop.id)}
                          className="p-1.5 text-slate-500 hover:text-red-300 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <select
                          value={prop.corner}
                          onChange={(e) =>
                            onUpdateCustomProp(prop.id, { corner: e.target.value as OverlayCorner })
                          }
                          className="rounded bg-[#111620] border border-white/10 px-2 py-1.5 text-slate-200"
                        >
                          {CORNERS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <label className="flex items-center gap-2 text-slate-400">
                          <span>Size</span>
                          <input
                            type="range"
                            min={0.4}
                            max={2.2}
                            step={0.1}
                            value={prop.scale}
                            onChange={(e) =>
                              onUpdateCustomProp(prop.id, { scale: Number(e.target.value) })
                            }
                            className="flex-1 accent-amber-500"
                          />
                        </label>
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span>Opacity</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={prop.opacity}
                          onChange={(e) =>
                            onUpdateCustomProp(prop.id, { opacity: Number(e.target.value) })
                          }
                          className="flex-1 accent-amber-500"
                        />
                        <span className="font-mono-tabular w-8 text-right">
                          {Math.round(prop.opacity * 100)}%
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'watermark' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Optional corner watermark overlay for free-tier branding or creator handles. Disabled by default so your stage stays clean unless you turn it on.
              </p>

              <label className="flex items-center justify-between rounded-lg bg-[#0B0E14] border border-white/10 p-3 cursor-pointer">
                <span className="text-xs font-semibold text-white">Show stage watermark</span>
                <input
                  type="checkbox"
                  checked={watermark.enabled}
                  onChange={(e) => onChangeWatermark({ ...watermark, enabled: e.target.checked })}
                  className="accent-amber-500"
                />
              </label>

              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400">Watermark text</label>
                <input
                  type="text"
                  maxLength={40}
                  value={watermark.text}
                  onChange={(e) => onChangeWatermark({ ...watermark, text: e.target.value })}
                  placeholder="ShellCast Studio"
                  className="w-full rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400">Corner placement</label>
                <select
                  value={watermark.corner}
                  onChange={(e) =>
                    onChangeWatermark({
                      ...watermark,
                      corner: e.target.value as WatermarkConfig['corner'],
                    })
                  }
                  className="w-full rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </div>

              <label className="flex items-center gap-3 text-xs text-slate-400">
                <span>Opacity</span>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={watermark.opacity}
                  onChange={(e) =>
                    onChangeWatermark({ ...watermark, opacity: Number(e.target.value) })
                  }
                  className="flex-1 accent-amber-500"
                />
                <span className="font-mono-tabular w-9 text-right">
                  {Math.round(watermark.opacity * 100)}%
                </span>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
