/** One shared sheet of faceted crystals. Moving pieces only reference their cut. */
const cuts = [
  'M50 87C37 76 11 58 11 36C11 23 20 14 32 14Q43 14 50 24Q57 14 68 14C80 14 89 23 89 36C89 58 63 76 50 87Z',
  'M50 9L62 35 91 39 70 59 76 87 50 73 24 87 30 59 9 39 38 35Z',
  'M29 14H71L86 29V71L71 86H29L14 71V29Z',
  'M50 9L89 50 50 91 11 50Z',
  'M50 8C44 18 18 39 18 59A32 31 0 0 0 82 59C82 39 56 18 50 8Z',
];

const hues = [
  ['#ffe7e5', '#f5a7b7', '#d66380', '#873958'],
  ['#fff2d3', '#ffd293', '#de994c', '#9b562f'],
  ['#d2fff1', '#86e4c8', '#45b89c', '#1c655e'],
  ['#e2f8ff', '#9edaff', '#569ee1', '#305d95'],
  ['#f4eaff', '#cdb4fb', '#9a7bda', '#544083'],
];

function Stone({ i, children }: { i: number; children: React.ReactNode }) {
  const d = cuts[i]!;
  return (
    <g id={`ny27-gem-${i}`} strokeLinejoin="round">
      <path d={d} fill="#071830" opacity=".36" transform="translate(0 2.5)" />
      <path d={d} fill={`url(#ny27-body-${i})`} fillOpacity=".9" />
      {children}
      <path d={d} fill="url(#ny27-reflection)" stroke="url(#ny27-edge)" strokeWidth="1.45" />
    </g>
  );
}

export function GemDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="ny27-edge" x1=".2" y1="0" x2=".8" y2="1">
          <stop stopColor="#fff9ed" />
          <stop offset=".33" stopColor="#fff4d6" stopOpacity=".7" />
          <stop offset=".63" stopColor="#e4cda9" stopOpacity=".38" />
          <stop offset="1" stopColor="#fff2d9" stopOpacity=".89" />
        </linearGradient>
        <linearGradient id="ny27-reflection" x1=".28" y1=".08" x2=".84" y2=".88">
          <stop stopColor="#fff" stopOpacity=".07" />
          <stop offset=".29" stopColor="#fff" stopOpacity=".23" />
          <stop offset=".3" stopColor="#fff" stopOpacity="0" />
          <stop offset=".7" stopColor="#fff" stopOpacity="0" />
          <stop offset=".9" stopColor="#fff" stopOpacity=".14" />
          <stop offset="1" stopColor="#fff" stopOpacity=".02" />
        </linearGradient>
        {hues.map(([light, mid, hue, shade], i) => (
          <linearGradient key={i} id={`ny27-body-${i}`} x1=".18" y1="0" x2=".68" y2="1">
            <stop stopColor={light} />
            <stop offset=".25" stopColor={mid} />
            <stop offset=".53" stopColor={hue} />
            <stop offset=".76" stopColor={shade} />
            <stop offset="1" stopColor={mid} />
          </linearGradient>
        ))}
        {hues.map(([light, mid, hue, shade], i) => (
          <radialGradient key={i} id={`ny27-table-${i}`} cx=".72" cy="1.07" r="1.08">
            <stop stopColor={light} />
            <stop offset=".31" stopColor={mid} />
            <stop offset=".72" stopColor={hue} />
            <stop offset="1" stopColor={shade} />
          </radialGradient>
        ))}

        <Stone i={0}>
          <path d="M11 36L32 14 25 41 17 55ZM50 24L68 14 60 29ZM77 42L89 36 81 58 63 63Z" fill="#843955" opacity=".58" />
          <path d="M17 55L25 41 35 60 50 87ZM50 87L63 63 81 58Z" fill="#ffc8c0" opacity=".79" />
          <path d="M25 41L32 14 50 24 45 33ZM60 29L68 14 83 21 77 42Z" fill="#ffdfe1" opacity=".74" />
          <path d="M25 41L37 27 50 34 63 27 77 42 65 61 50 70 35 60Z" fill="url(#ny27-table-0)" />
          <path d="M25 41L37 27 50 34 34 51ZM50 70L65 61 50 87Z" fill="#ffdae0" opacity=".48" />
          <path d="M14 36Q16 18 32 17M56 21Q64 14 74 18M35 60L50 70 65 61" fill="none" stroke="#fff5ed" strokeOpacity=".83" strokeWidth="1.5" />
        </Stone>

        <Stone i={1}>
          <path d="M50 9L50 49 38 35ZM9 39L50 49 30 59ZM50 49L50 73 76 87Z" fill="#fff2cf" opacity=".83" />
          <path d="M50 9L62 35 50 49ZM50 49L91 39 70 59ZM50 49L50 73 24 87Z" fill="#a45f35" opacity=".66" />
          <path d="M62 35L91 39 50 49ZM24 87L30 59 50 49Z" fill="#ffdc9f" opacity=".81" />
          <path d="M50 28L59 39 70 46 62 60 50 65 38 60 30 46 41 39Z" fill="url(#ny27-table-1)" opacity=".83" />
          <path d="M30 46L41 39 50 28 50 48ZM50 65L70 46 62 60Z" fill="#fff3cd" opacity=".46" />
          <path d="M50 12L50 29M14 40L38 36 46 19M69 60L74 83" fill="none" stroke="#ffffee" strokeWidth="1.4" strokeOpacity=".81" />
        </Stone>

        <Stone i={2}>
          <path d="M14 29L29 14 35 27 27 35ZM86 29V71L73 65V35ZM29 86L14 71 27 65 35 73Z" fill="#13524e" opacity=".58" />
          <path d="M29 14H71L65 27H35ZM14 29V71L27 65V35ZM86 71L71 86 65 73 73 65Z" fill="#defbed" opacity=".72" />
          <path d="M35 27H65L73 35V65L65 73H35L27 65V35Z" fill="url(#ny27-table-2)" />
          <path d="M35 27H65L35 41 27 65V35ZM65 73H35L64 64 73 35V65Z" fill="#cefbe9" opacity=".41" />
          <path d="M29 14L35 27H65L71 14M14 29L27 35V65L14 71M35 73H65L73 65V35M18 29L30 17H58" fill="none" stroke="#ebfffc" strokeOpacity=".78" strokeWidth="1.15" />
        </Stone>

        <Stone i={3}>
          <path d="M11 50L50 9 33 46ZM50 91L89 50 67 55Z" fill="#ecfbff" opacity=".86" />
          <path d="M11 50L50 91 33 46ZM50 9L89 50 67 55Z" fill="#164a89" opacity=".54" />
          <path d="M11 50L50 27 89 50 50 73Z" fill="#adeaff" opacity=".48" />
          <path d="M50 24L73 50 50 76 27 50Z" fill="url(#ny27-table-3)" />
          <path d="M27 50L50 24 42 50 50 76ZM50 76L73 50 55 54Z" fill="#d4f7ff" opacity=".52" />
          <path d="M17 48L50 13M27 50L50 24 73 50M50 76L73 50" fill="none" stroke="#f6fcff" strokeOpacity=".73" strokeWidth="1.3" />
        </Stone>

        <Stone i={4}>
          <path d="M50 8L40 40 18 59ZM18 59L34 68 50 90A32 31 0 0 1 18 59Z" fill="#e4d9ff" opacity=".59" />
          <path d="M50 8L62 42 82 59ZM82 59L64 69 50 90A32 31 0 0 0 82 59Z" fill="#49367d" opacity=".55" />
          <path d="M50 25L71 55 64 69 50 79 34 68 29 55Z" fill="url(#ny27-table-4)" />
          <path d="M50 25L29 55 34 68 46 43ZM64 69L71 55 76 75 50 90Z" fill="#f1e5ff" opacity=".41" />
          <path d="M22 58Q22 48 40 29M34 68L50 79 64 69M52 15L69 37" fill="none" stroke="#f7f5ff" strokeWidth="1.4" strokeOpacity=".86" />
        </Stone>
      </defs>
    </svg>
  );
}

export function Gem({ kind }: { kind: number }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" display="block" aria-hidden="true" focusable="false">
      <use href={`#ny27-gem-${kind}`} />
    </svg>
  );
}
