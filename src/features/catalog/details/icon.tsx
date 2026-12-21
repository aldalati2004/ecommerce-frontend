const shapes = {
  close: "M6 6l12 12M18 6 6 18",
  arrow: "m9 5 7 7-7 7",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  zoom: "M15 15l6 6M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0M7 10h6m-3-3v6",
  shrink: "M15 15l6 6M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0M7 10h6",
  cart: "M2 3h3l3 13h11l2-8H7M14 2v4m-2-2h4M11 20a1 1 0 1 0-2 0 1 1 0 1 0 2 0m8 0a1 1 0 1 0-2 0 1 1 0 1 0 2 0",
  check: "m5 12 4 4L19 6",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  image: "M3 4h18v16H3zM4 17l6-6 4 4 3-3 4 4M15 8h1",
};

export function Icon({ name }: { name: keyof typeof shapes }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={shapes[name]} />
  </svg>;
}
