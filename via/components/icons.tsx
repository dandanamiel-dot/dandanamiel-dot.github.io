const P: Record<string, string> = {
  home: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
  send: 'M4 12 20 4l-4 16-5-6zM11 14l9-10',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0-1-5.8M18 15c2.500.6 4 2.500 4 6',
  group: 'M4 5h16M4 12h16M4 19h10',
  template: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  inbox: 'M4 5h16v11H9l-5 4z',
  chart: 'M4 20h16M7 20v-7M12 20V6M17 20v-10',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.500v.1',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};
export function Icon({ n, size = 20 }: { n: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'more' ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[n]} /></svg>;
}
