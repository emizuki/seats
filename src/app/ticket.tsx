export function Ticket() {
  return <svg className="ticket" viewBox="0 0 460 220" aria-hidden="true" stroke="#211d29" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
    <defs>
      <path id="paper" d="M0 0h348v58a16 16 0 0 0 0 32v58H0V90a16 16 0 0 0 0-32Z"/>
      <g id="seat">
        <path d="M9 52v39m48-39v39M17 90h-9m57 0h-9M1 43h65" fill="none" strokeWidth="4"/>
        <rect x="5" width="56" height="48" rx="12"/>
        <path d="M5 41h56l5 14q2 10-8 10H8q-10 0-8-10Z"/>
        <path d="M10 41h46"/>
      </g>
      <path id="spark" d="M0-18Q2-2 15 0Q2 2 0 18Q-2 2-15 0Q-2-2 0-18Z"/>
    </defs>
    <g transform="translate(51 57) rotate(-7)">
      <use href="#paper" x="7" y="8" fill="#211d29"/>
      <use href="#paper" fill="#c7b8ff"/>
      <path d="M267 1v146" strokeDasharray="4 7"/>
      <use href="#seat" x="32" y="29" fill="#fffdf8"/>
      <use href="#seat" x="108" y="29" fill="#d8ff74"/>
      <use href="#seat" x="184" y="29" fill="#fffdf8"/>
      <path d="M131 45v3m20-3v3m-17 5q7 9 14 0" fill="none"/>
      <g transform="translate(279 127) rotate(-90)" fill="#211d29" stroke="none">
        <text x="53" y="14" textAnchor="middle" fontFamily="monospace" fontSize="13" fontWeight="bold" letterSpacing="3">ADMIT ONE</text>
        {[0,4,7,14,18,20,28,34,39,41,48,54,60,65,69,76,80,83,90,94,102,106].map((x,i)=><rect key={x} x={x} y="23" width={[2,1,4][i%3]} height="23"/>)}
      </g>
    </g>
    <use href="#spark" x="38" y="33" fill="#d8ff74"/><use href="#spark" x="434" y="137" fill="#9263fa"/>
    <path d="M17 132l11-1m-5 21 11-7M411 39l13-8m-9 23 17 2M231 198l2 11m12-15 10 9" fill="none"/>
  </svg>;
}
