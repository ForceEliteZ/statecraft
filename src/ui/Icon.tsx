const paths = {
  healthcare: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  borders: "M3 5h18v4H3zM5 9v12m14-12v12M2 21h6m8 0h6M9 14h6m-3-3 3 3-3 3",
  education: "M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v9",
  energy: "M13 2 4 14h7l-1 8 10-13h-8z",
  labor: "M3 7h18v13H3zM8 7V4h8v3M3 12h18m-9-1v3",
  crises: "M2 12h4l3-8 5 16 3-8h5",
  un: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
  domestic: "M3 20h18M5 16v-4m7 4V5m7 11V9",
  agencies: "M3 5h7l2 3h9v12H3zM3 11h18",
  military: "M12 3 4 6v6q0 5 8 9 8-4 8-9V6zM8 11l4-3 4 3m-8 4 4-3 4 3",
  intel: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  diplomacy: "M4 21V4m0 1q4-3 8 0t8 0v10q-4 3-8 0t-8 0",
  government: "M2 9 12 3l10 6H2m4 3v5m6-5v5m6-5v5M3 20h18",
  cabinet: "M15 20v-2a6 6 0 0 0-12 0v2M12 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0m4-3q6 3 0 6m1 4q5 1 4 7",
  focus: "M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4m0 4L21 3m-4 0v4h4",
  power: "M13 2 4 14h7l-1 8 10-13h-8z",
  phone: "M5 3h4l1 5-3 2q2 5 7 7l2-3 5 1v4q0 2-2 2C11 21 3 13 3 5q0-2 2-2Z",
  sign: "M3 18l1-5L15 2l4 4L8 17zM13 4l4 4M3 21h18",
  veto: "M6 3h12v18H6zM9 9l6 6m0-6-6 6",
  bills: "M5 3h10l4 4v14H5zM9 9h3m-3 4h6m-6 4h6",
  on: "M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12",
  off: "M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
