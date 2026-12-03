/**
 * kubiqo-Logo, Variante „Möbel-Silhouetten“: k = Bettpfosten mit Kopfband und Leiter, u = Sofa,
 * b = Bücherregal mit Schallplatte, i = Stehlampe, q = Standspiegel, o = Sitzpouf.
 * Für dunkle Flächen gezeichnet; Lampenfuß und Plattenrand folgen `currentColor`.
 * index.html enthält dieselbe Grafik für den Ladebildschirm und das Favicon (`MARK_SVG`).
 */
const WOOD = '#d4a373';
const WOOD_DARK = '#a9774a';
const SAND = '#e8c79a';

export const WORDMARK_SVG = `<svg viewBox="0 0 560 210" role="img" aria-label="kubiqo" xmlns="http://www.w3.org/2000/svg">
<rect x="6" y="10" width="16" height="140" rx="2" fill="${WOOD}"/>
<polygon points="22,96 70,60 80,72 22,114" fill="${WOOD}"/>
<g stroke="${SAND}" stroke-linecap="round"><line x1="26" y1="112" x2="62" y2="150" stroke-width="5"/><line x1="40" y1="102" x2="80" y2="148" stroke-width="5"/><line x1="35" y1="121.5" x2="50" y2="113.5" stroke-width="4"/><line x1="44" y1="131" x2="60" y2="125" stroke-width="4"/><line x1="53" y1="140.5" x2="70" y2="136.5" stroke-width="4"/></g>
<rect x="100" y="70" width="22" height="76" rx="10" fill="${SAND}"/><rect x="178" y="70" width="22" height="76" rx="10" fill="${SAND}"/>
<rect x="116" y="106" width="68" height="30" rx="7" fill="#f3dfbd"/><rect x="100" y="134" width="100" height="12" rx="3" fill="${WOOD_DARK}"/>
<rect x="107" y="146" width="6" height="6" fill="${WOOD_DARK}"/><rect x="187" y="146" width="6" height="6" fill="${WOOD_DARK}"/>
<rect x="216" y="10" width="26" height="140" rx="2" fill="${WOOD}"/>
<rect x="216" y="44" width="26" height="4" fill="${WOOD_DARK}"/><rect x="216" y="80" width="26" height="4" fill="${WOOD_DARK}"/><rect x="216" y="116" width="26" height="4" fill="${WOOD_DARK}"/>
<rect x="220" y="20" width="5" height="24" fill="#c8643c"/><rect x="226" y="16" width="5" height="28" fill="#7f9c84"/><rect x="232" y="23" width="6" height="21" fill="#f3dfbd"/>
<rect x="220" y="56" width="6" height="24" fill="#7f9c84"/><rect x="227" y="60" width="5" height="20" fill="${SAND}"/>
<circle cx="272" cy="113" r="36" fill="#26262b" stroke="currentColor" stroke-width="3"/>
<circle cx="272" cy="113" r="28" fill="none" stroke="#4a4a52" stroke-width="1.5"/><circle cx="272" cy="113" r="20" fill="none" stroke="#4a4a52" stroke-width="1.5"/>
<circle cx="272" cy="113" r="11" fill="#c8643c"/><circle cx="272" cy="113" r="2.5" fill="#ececf0"/>
<circle cx="336" cy="40" r="26" fill="#f6d38c" opacity="0.22"/><polygon points="326,20 346,20 354,52 318,52" fill="${SAND}"/>
<rect x="333" y="76" width="6" height="70" fill="currentColor"/><rect x="322" y="145" width="28" height="6" rx="3" fill="currentColor"/>
<rect x="434" y="82" width="9" height="114" rx="2" fill="${WOOD}"/><rect x="424" y="194" width="30" height="6" rx="3" fill="${WOOD_DARK}"/>
<circle cx="400" cy="111" r="36" fill="#a9c1cc" stroke="${WOOD}" stroke-width="6"/>
<line x1="380" y1="104" x2="398" y2="86" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.7"/><line x1="388" y1="116" x2="410" y2="94" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
<circle cx="512" cy="111" r="38" fill="#7f9c84"/>
<circle cx="512" cy="111" r="26" fill="none" stroke="#5f7d66" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="512" cy="111" r="13" fill="none" stroke="#5f7d66" stroke-width="2.5" stroke-dasharray="3 4"/>
<circle cx="512" cy="111" r="4" fill="#5f7d66"/>
</svg>`;

/** Kompaktes Zeichen (Favicon, schmale Kopfleiste): das „k“ aus Bettpfosten, Kopfband und Leiter */
export const MARK_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<rect width="32" height="32" rx="7" fill="#1d1d1f"/>
<rect x="8" y="5" width="4.5" height="22" rx="0.6" fill="${WOOD}"/>
<polygon points="12.5,17 21.5,10.5 23.5,13 12.5,20.5" fill="${WOOD}"/>
<g stroke="${SAND}" stroke-linecap="round" stroke-width="1.5"><line x1="13" y1="20" x2="19" y2="27"/><line x1="15.5" y1="18.5" x2="23" y2="26.5"/><line x1="15" y1="22.3" x2="17.7" y2="20.8"/><line x1="17" y1="24.6" x2="20" y2="23.2"/></g>
</svg>`;
