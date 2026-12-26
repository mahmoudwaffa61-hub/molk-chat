/* Sticker set: flat vector art, 512x512, drawn inline as SVG data URIs.
   Each entry: { id, label (Arabic caption shown under the art), svg } */
const STICKERS = [
  {
    id: 'laugh',
    label: 'هههههه',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FFD84D"/>
      <circle cx="256" cy="256" r="158" fill="#FFE9A8" stroke="#241a05" stroke-width="12"/>
      <path d="M150 210 q38 -46 76 0" fill="none" stroke="#241a05" stroke-width="18" stroke-linecap="round"/>
      <path d="M286 210 q38 -46 76 0" fill="none" stroke="#241a05" stroke-width="18" stroke-linecap="round"/>
      <path d="M160 290 q96 130 192 0 z" fill="#241a05"/>
      <path d="M212 356 q44 46 88 0 z" fill="#FF6B6B"/>
      <circle cx="132" cy="300" r="26" fill="#FF9F9F" opacity=".55"/>
      <circle cx="380" cy="300" r="26" fill="#FF9F9F" opacity=".55"/>
    </svg>`
  },
  {
    id: 'love',
    label: 'حبيبي',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FFB3C7"/>
      <circle cx="256" cy="256" r="158" fill="#FFD9E2" stroke="#3a0d1c" stroke-width="12"/>
      <path d="M186 214 q22 -30 44 0" fill="none" stroke="#3a0d1c" stroke-width="16" stroke-linecap="round"/>
      <path d="M282 214 q22 -30 44 0" fill="none" stroke="#3a0d1c" stroke-width="16" stroke-linecap="round"/>
      <path d="M180 300 q76 74 152 0" fill="none" stroke="#3a0d1c" stroke-width="16" stroke-linecap="round"/>
      <path d="M256 196 c-30 -46 -104 -18 -104 34 0 46 58 76 104 112 46 -36 104 -66 104 -112 0 -52 -74 -80 -104 -34 z" fill="#FF3B6B" opacity=".0"/>
      <path d="M92 128 c-18 -28 -62 -11 -62 20 0 27 35 45 62 67 27 -22 62 -40 62 -67 0 -31 -44 -48 -62 -20 z" fill="#FF3B6B"/>
      <path d="M420 132 c-14 -22 -48 -9 -48 16 0 21 27 35 48 52 21 -17 48 -31 48 -52 0 -25 -34 -38 -48 -16 z" fill="#FF7AA0"/>
      <circle cx="140" cy="330" r="24" fill="#FF8FB0" opacity=".6"/>
      <circle cx="372" cy="330" r="24" fill="#FF8FB0" opacity=".6"/>
    </svg>`
  },
  {
    id: 'cry',
    label: 'خلاص بقى',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#7EC8FF"/>
      <circle cx="256" cy="248" r="156" fill="#DCF1FF" stroke="#0a2740" stroke-width="12"/>
      <path d="M148 196 q34 34 68 0" fill="none" stroke="#0a2740" stroke-width="16" stroke-linecap="round"/>
      <path d="M296 196 q34 34 68 0" fill="none" stroke="#0a2740" stroke-width="16" stroke-linecap="round"/>
      <path d="M186 340 q70 -70 140 0" fill="none" stroke="#0a2740" stroke-width="16" stroke-linecap="round"/>
      <path d="M168 224 q-16 54 0 74 q18 -20 0 -74" fill="#2E9BFF"/>
      <path d="M344 224 q-16 54 0 74 q18 -20 0 -74" fill="#2E9BFF"/>
      <circle cx="126" cy="318" r="22" fill="#8FD3FF" opacity=".7"/>
      <circle cx="386" cy="318" r="22" fill="#8FD3FF" opacity=".7"/>
    </svg>`
  },
  {
    id: 'angry',
    label: 'مش فاضي',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FF6B5E"/>
      <circle cx="256" cy="256" r="158" fill="#FFD1CC" stroke="#3a0b06" stroke-width="12"/>
      <path d="M146 186 L222 216" stroke="#3a0b06" stroke-width="18" stroke-linecap="round"/>
      <path d="M366 186 L290 216" stroke="#3a0b06" stroke-width="18" stroke-linecap="round"/>
      <circle cx="196" cy="248" r="18" fill="#3a0b06"/>
      <circle cx="316" cy="248" r="18" fill="#3a0b06"/>
      <path d="M186 348 q70 -58 140 0" fill="none" stroke="#3a0b06" stroke-width="16" stroke-linecap="round"/>
      <path d="M420 108 l-40 20 8 26 -46 8" fill="none" stroke="#FFE066" stroke-width="12" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: 'sleep',
    label: 'تصبح على خير',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#4B3F9E"/>
      <circle cx="256" cy="262" r="156" fill="#CFCBF7" stroke="#150f3a" stroke-width="12"/>
      <path d="M160 236 q36 30 72 0" fill="none" stroke="#150f3a" stroke-width="16" stroke-linecap="round"/>
      <path d="M280 236 q36 30 72 0" fill="none" stroke="#150f3a" stroke-width="16" stroke-linecap="round"/>
      <ellipse cx="256" cy="326" rx="34" ry="26" fill="#150f3a"/>
      <path d="M388 120 a58 58 0 1 0 40 96 a46 46 0 0 1 -40 -96 z" fill="#FFE066"/>
      <text x="96" y="150" font-family="system-ui,sans-serif" font-size="52" font-weight="700" fill="#FFE066">Z</text>
      <text x="132" y="104" font-family="system-ui,sans-serif" font-size="36" font-weight="700" fill="#FFE066">z</text>
    </svg>`
  },
  {
    id: 'cool',
    label: 'جامد يا وحش',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#3FD6C6"/>
      <circle cx="256" cy="256" r="158" fill="#D6FFF9" stroke="#04332e" stroke-width="12"/>
      <rect x="140" y="206" width="104" height="70" rx="26" fill="#12242b"/>
      <rect x="268" y="206" width="104" height="70" rx="26" fill="#12242b"/>
      <path d="M244 232 h24" stroke="#12242b" stroke-width="14"/>
      <path d="M140 226 L112 216 M372 226 L400 216" stroke="#12242b" stroke-width="12" stroke-linecap="round"/>
      <path d="M186 330 q70 56 140 0" fill="none" stroke="#04332e" stroke-width="16" stroke-linecap="round"/>
      <circle cx="126" cy="316" r="20" fill="#8CF0E4"/>
    </svg>`
  },
  {
    id: 'heart',
    label: 'بحبك',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FFE3EC"/>
      <path d="M256 430 C150 350 62 300 62 206 62 140 128 108 178 132 214 149 240 176 256 200 272 176 298 149 334 132 384 108 450 140 450 206 450 300 362 350 256 430 Z" fill="#FF2D55" stroke="#4a0013" stroke-width="12" stroke-linejoin="round"/>
      <path d="M170 190 q-34 14 -34 50" fill="none" stroke="#FFB3C4" stroke-width="20" stroke-linecap="round"/>
      <path d="M330 330 l10 26 26 10 -26 10 -10 26 -10 -26 -26 -10 26 -10 z" fill="#FFF3B0"/>
    </svg>`
  },
  {
    id: 'star',
    label: 'برافو',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FFB84D"/>
      <path d="M256 74 L318 218 474 236 356 342 392 496 256 416 120 496 156 342 38 236 194 218 Z" fill="#FFE066" stroke="#5a3600" stroke-width="12" stroke-linejoin="round"/>
      <circle cx="216" cy="266" r="16" fill="#5a3600"/>
      <circle cx="296" cy="266" r="16" fill="#5a3600"/>
      <path d="M222 316 q34 30 68 0" fill="none" stroke="#5a3600" stroke-width="12" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: 'rocket',
    label: 'يلا بينا',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#2B2140"/>
      <circle cx="86" cy="96" r="6" fill="#fff" opacity=".8"/><circle cx="150" cy="60" r="4" fill="#fff" opacity=".6"/>
      <circle cx="420" cy="110" r="5" fill="#fff" opacity=".7"/><circle cx="380" cy="70" r="3" fill="#fff" opacity=".5"/>
      <circle cx="90" cy="200" r="4" fill="#fff" opacity=".5"/>
      <path d="M256 60 C316 130 330 250 300 350 L212 350 C182 250 196 130 256 60 Z" fill="#F2F4F8" stroke="#0d0a17" stroke-width="12" stroke-linejoin="round"/>
      <circle cx="256" cy="200" r="42" fill="#7EC8FF" stroke="#0d0a17" stroke-width="12"/>
      <path d="M212 300 L160 372 L214 356 Z" fill="#FF5C5C" stroke="#0d0a17" stroke-width="10" stroke-linejoin="round"/>
      <path d="M300 300 L352 372 L298 356 Z" fill="#FF5C5C" stroke="#0d0a17" stroke-width="10" stroke-linejoin="round"/>
      <path d="M226 356 q30 100 30 100 0 0 30 -100 z" fill="#FFB84D"/>
      <path d="M240 360 q16 56 16 56 0 0 16 -56 z" fill="#FFE066"/>
    </svg>`
  },
  {
    id: 'fire',
    label: 'نار',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#2A1408"/>
      <path d="M256 60 C300 150 372 176 372 268 372 350 320 412 256 412 192 412 140 350 140 268 140 210 176 176 196 140 210 178 226 190 246 196 236 150 244 100 256 60 Z" fill="#FF7A18" stroke="#3d1a00" stroke-width="12" stroke-linejoin="round"/>
      <path d="M256 196 C286 250 320 268 320 316 320 364 292 392 256 392 220 392 192 364 192 316 192 284 212 262 226 236 236 262 246 272 258 276 250 248 252 218 256 196 Z" fill="#FFD84D"/>
      <path d="M256 300 C272 326 286 336 286 352 286 372 272 384 256 384 240 384 226 372 226 352 226 336 240 326 256 300 Z" fill="#FFF3B0"/>
    </svg>`
  },
  {
    id: 'coffee',
    label: 'قهوة؟',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#F3E3D3"/>
      <path d="M150 210 h180 v110 a90 90 0 0 1 -180 0 z" fill="#FFFFFF" stroke="#3d2a1a" stroke-width="12" stroke-linejoin="round"/>
      <path d="M330 236 h34 a44 44 0 0 1 0 88 h-34" fill="none" stroke="#3d2a1a" stroke-width="12"/>
      <ellipse cx="240" cy="212" rx="90" ry="20" fill="#8B5E3C" stroke="#3d2a1a" stroke-width="10"/>
      <ellipse cx="240" cy="424" rx="128" ry="18" fill="#E0C9B0"/>
      <path d="M204 150 q-16 -30 0 -56 M248 150 q-16 -30 0 -56 M292 150 q-16 -30 0 -56" fill="none" stroke="#B99C82" stroke-width="12" stroke-linecap="round"/>
      <path d="M120 120 l14 22 22 14 -22 14 -14 22 -14 -22 -22 -14 22 -14 z" fill="#FFC94D"/>
    </svg>`
  },
  {
    id: 'party',
    label: 'مبروك',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#6C4BE0"/>
      <path d="M120 400 L210 168 L344 302 Z" fill="#FFD84D" stroke="#241a05" stroke-width="12" stroke-linejoin="round"/>
      <path d="M210 168 L344 302 L300 344 L166 210 Z" fill="#FF8A3D" opacity=".9"/>
      <circle cx="404" cy="126" r="16" fill="#7EF0C0"/>
      <circle cx="330" cy="88" r="12" fill="#FF6B6B"/>
      <circle cx="430" cy="230" r="12" fill="#7EC8FF"/>
      <circle cx="120" cy="120" r="12" fill="#FFE066"/>
      <circle cx="256" cy="70" r="9" fill="#FF9FDB"/>
      <circle cx="392" cy="330" r="10" fill="#FFE066"/>
      <path d="M370 176 l8 20 20 8 -20 8 -8 20 -8 -20 -20 -8 20 -8 z" fill="#FFF3B0"/>
    </svg>`
  },
  {
    id: 'thumbsup',
    label: 'تمام',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#2FBF71"/>
      <rect x="128" y="250" width="256" height="150" rx="44" fill="#FFC894" stroke="#3a2410" stroke-width="12"/>
      <rect x="186" y="140" width="86" height="150" rx="43" fill="#FFD9B3" stroke="#3a2410" stroke-width="12"/>
      <path d="M200 250 h60 M200 300 h60 M200 350 h60" stroke="#C98F5E" stroke-width="10" stroke-linecap="round" opacity=".6"/>
      <rect x="128" y="250" width="60" height="150" rx="26" fill="#FFD9B3" stroke="#3a2410" stroke-width="12"/>
    </svg>`
  },
  {
    id: 'cat',
    label: 'مياو',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="110" fill="#FFD3A5"/>
      <path d="M150 180 L136 84 L214 138 Z" fill="#F79A4A" stroke="#4a2606" stroke-width="12" stroke-linejoin="round"/>
      <path d="M362 180 L376 84 L298 138 Z" fill="#F79A4A" stroke="#4a2606" stroke-width="12" stroke-linejoin="round"/>
      <circle cx="256" cy="262" r="150" fill="#FFC48A" stroke="#4a2606" stroke-width="12"/>
      <circle cx="206" cy="238" r="20" fill="#3a1e04"/>
      <circle cx="306" cy="238" r="20" fill="#3a1e04"/>
      <path d="M244 288 h24 l-12 16 z" fill="#E06A6A"/>
      <path d="M256 304 q-26 30 -46 6 M256 304 q26 30 46 6" fill="none" stroke="#4a2606" stroke-width="10" stroke-linecap="round"/>
      <path d="M120 262 l-64 -14 M120 286 l-64 14 M392 262 l64 -14 M392 286 l64 14" stroke="#4a2606" stroke-width="8" stroke-linecap="round"/>
    </svg>`
  }
];

function stickerById(id){ return STICKERS.find(s => s.id === id) || null; }
function stickerSrc(id){ const s = stickerById(id); return s ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg) : ''; }
