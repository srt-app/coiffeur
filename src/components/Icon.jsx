const P = {
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  calendar: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.5-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 010 6.500M17 14c2.500.500 4 3 4 6',
  wallet: 'M4 7h15v12H4zM4 7l11-3v3M15 13h4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  person: 'M12 11a4 4 0 100-8 4 4 0 000 8zM5 21c0-4 3-7 7-7s7 3 7 7',
  sparkle: 'M12 3c1 5 3 7 8 9-5 2-7 4-8 9-1-5-3-7-8-9 5-2 7-4 8-9z',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  percent: 'M6 18L18 6M7.500 9a1.500 1.500 0 100-3 1.500 1.500 0 000 3zM16.500 18a1.500 1.500 0 100-3 1.500 1.500 0 000 3z',
  chart: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  gift: 'M4 10h16v4H4zM6 14v6h12v-6M12 10v10M12 10c-6 0-5-7 0 0 5-7 6 0 0 0',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  key: 'M8 15a4 4 0 110-8 4 4 0 010 8zM12 11h9M18 11v4M21 11v3',
  chevron: 'M9 5l7 7-7 7',
  logout: 'M14 4H5v16h9M10 12h10M17 9l3 3-3 3',
}
export default function Icon({ name, size = 22 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.6 : 1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>
}
