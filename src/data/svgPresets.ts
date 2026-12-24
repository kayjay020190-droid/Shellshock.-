import type { SvgRigPreset } from "../types/studio";

export const SVG_RIG_PRESETS: SvgRigPreset[] = [
  {
    id: "roasted-peanut",
    name: "Roasted Peanut",
    subtitle: "Classic shell with headset & tag",
    defaultCutoutOffset: { x: 0, y: -0.06, scale: 1.0 },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g id="layer-glow" data-layer-name="Ambient Glow">
    <ellipse cx="256" cy="264" rx="148" ry="198" fill="#F59E0B" opacity="0.16" />
  </g>
  <g id="layer-shell" data-layer-name="Peanut Shell">
    <path d="M256 62 C328 62 368 124 352 192 C340 232 328 242 336 276 C356 352 334 446 256 446 C178 446 156 352 176 276 C184 242 172 232 160 192 C144 124 184 62 256 62 Z" fill="#C98D4F" stroke="#5A3314" stroke-width="10" />
  </g>
  <g id="layer-texture" data-layer-name="Shell Ridges">
    <path d="M198 110 C220 185 210 315 194 404" fill="none" stroke="#8C5320" stroke-width="6" stroke-linecap="round" opacity="0.55" />
    <path d="M256 88 C264 185 248 310 256 426" fill="none" stroke="#8C5320" stroke-width="6" stroke-linecap="round" opacity="0.45" />
    <path d="M314 110 C292 185 302 315 318 404" fill="none" stroke="#8C5320" stroke-width="6" stroke-linecap="round" opacity="0.55" />
    <ellipse cx="212" cy="128" rx="18" ry="44" fill="#F2C894" opacity="0.32" transform="rotate(-14 212 128)" />
  </g>
  <g id="layer-headset" data-layer-name="Gaming Headset">
    <path d="M142 198 C142 86 370 86 370 198" fill="none" stroke="#1E293B" stroke-width="18" stroke-linecap="round" />
    <rect x="116" y="168" width="38" height="72" rx="16" fill="#0F172A" stroke="#F59E0B" stroke-width="4" />
    <rect x="358" y="168" width="38" height="72" rx="16" fill="#0F172A" stroke="#F59E0B" stroke-width="4" />
    <path d="M135 236 Q142 290 214 294" fill="none" stroke="#334155" stroke-width="8" stroke-linecap="round" />
    <circle cx="218" cy="294" r="10" fill="#0F172A" stroke="#F59E0B" stroke-width="3" />
  </g>
  <g id="layer-badge" data-layer-name="Stream Banner">
    <rect x="166" y="348" width="180" height="44" rx="10" fill="#111827" stroke="#F59E0B" stroke-width="4" />
    <text id="stream-tag" x="256" y="377" text-anchor="middle" font-family="Outfit, sans-serif" font-size="22" font-weight="700" fill="#FEF3C7">BURNT PEANUT</text>
  </g>
</svg>`,
  },
  {
    id: "tactical-peanut",
    name: "Tactical Operator",
    subtitle: "Combat helmet & raid rig",
    defaultCutoutOffset: { x: 0, y: -0.02, scale: 1.0 },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g id="layer-aura" data-layer-name="Raid Spotlight">
    <circle cx="256" cy="264" r="190" fill="#10B981" opacity="0.12" />
  </g>
  <g id="layer-body" data-layer-name="Peanut Shell">
    <path d="M256 76 C322 76 358 134 344 198 C334 236 322 246 332 280 C350 354 328 442 256 442 C184 442 162 354 180 280 C190 246 178 236 168 198 C154 134 190 76 256 76 Z" fill="#BC7E42" stroke="#4D2B10" stroke-width="10" />
  </g>
  <g id="layer-vest" data-layer-name="Plate Carrier">
    <path d="M174 316 L338 316 L326 420 L186 420 Z" fill="#3F4B36" stroke="#1E241A" stroke-width="6" />
    <rect x="206" y="336" width="100" height="36" rx="6" fill="#283022" stroke="#657359" stroke-width="3" />
  </g>
  <g id="layer-helmet" data-layer-name="Combat Helmet">
    <path d="M142 168 C142 74 370 74 370 168 Z" fill="#4A5640" stroke="#1F241B" stroke-width="8" />
    <rect x="234" y="96" width="44" height="34" rx="6" fill="#1F241B" stroke="#9CA3AF" stroke-width="3" />
    <path d="M138 164 L374 164" stroke="#1F241B" stroke-width="12" stroke-linecap="round" />
  </g>
  <g id="layer-callsign" data-layer-name="Callsign Patch">
    <text id="callsign-text" x="256" y="361" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="18" font-weight="700" fill="#D9F99D">EXTRACT READY</text>
  </g>
</svg>`,
  },
  {
    id: "juice-box",
    name: "Juice Box",
    subtitle: "Retro carton with bendy straw",
    defaultCutoutOffset: { x: 0, y: 0.02, scale: 0.96 },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g id="layer-shadow" data-layer-name="Carton Shadow">
    <ellipse cx="256" cy="454" rx="130" ry="22" fill="#000000" opacity="0.35" />
  </g>
  <g id="layer-straw" data-layer-name="Bendy Straw">
    <path d="M322 126 L322 56 L388 38" fill="none" stroke="#F8FAFC" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M322 126 L322 56 L388 38" fill="none" stroke="#EF4444" stroke-width="6" stroke-dasharray="10 10" stroke-linecap="round" />
  </g>
  <g id="layer-carton" data-layer-name="Juice Carton">
    <rect x="136" y="122" width="240" height="314" rx="22" fill="#FB923C" stroke="#7C2D12" stroke-width="10" />
    <path d="M136 176 L376 176" stroke="#7C2D12" stroke-width="6" opacity="0.35" />
  </g>
  <g id="layer-stripe" data-layer-name="Flavor Band">
    <rect x="141" y="324" width="230" height="72" fill="#FEF3C7" />
    <text id="flavor-text" x="256" y="368" text-anchor="middle" font-family="Outfit, sans-serif" font-size="26" font-weight="700" fill="#9A3412">100% CHAOS</text>
  </g>
</svg>`,
  },
  {
    id: "cranky-potato",
    name: "Baked Potato",
    subtitle: "Foil-wrapped spud with butter",
    defaultCutoutOffset: { x: 0, y: 0.01, scale: 1.0 },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g id="layer-aura" data-layer-name="Heat Haze">
    <ellipse cx="256" cy="272" rx="164" ry="178" fill="#FBBF24" opacity="0.14" />
  </g>
  <g id="layer-spud" data-layer-name="Potato Body">
    <path d="M256 96 C348 96 392 174 386 270 C380 368 332 432 256 432 C174 432 124 366 126 266 C128 168 172 96 256 96 Z" fill="#B4824E" stroke="#45270F" stroke-width="10" />
    <circle cx="178" cy="186" r="7" fill="#6E441F" opacity="0.5" />
    <circle cx="332" cy="212" r="9" fill="#6E441F" opacity="0.5" />
    <circle cx="192" cy="346" r="8" fill="#6E441F" opacity="0.5" />
  </g>
  <g id="layer-butter" data-layer-name="Butter Crown">
    <rect x="218" y="74" width="76" height="44" rx="8" fill="#FDE047" stroke="#A16207" stroke-width="6" transform="rotate(-6 256 96)" />
  </g>
  <g id="layer-foil" data-layer-name="Foil Wrap">
    <path d="M132 332 Q256 364 380 332 L352 424 Q256 446 160 424 Z" fill="#CBD5E1" stroke="#475569" stroke-width="6" />
    <text id="spud-label" x="256" y="394" text-anchor="middle" font-family="Outfit, sans-serif" font-size="22" font-weight="700" fill="#1E293B">EXTRA SALTY</text>
  </g>
</svg>`,
  },
];
