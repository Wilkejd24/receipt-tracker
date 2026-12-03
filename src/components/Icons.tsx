const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const HomeIcon = () => (<svg {...base}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></svg>);
export const ReceiptIcon = () => (<svg {...base}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>);
export const CarIcon = () => (<svg {...base}><path d="M5 16l1.5-5a2 2 0 011.9-1.4h7.2a2 2 0 011.9 1.4L19 16" /><rect x="3" y="16" width="18" height="4" rx="1.5" /><circle cx="7.5" cy="18" r=".6" /><circle cx="16.5" cy="18" r=".6" /></svg>);
export const GearIcon = () => (<svg {...base}><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.5 2.7a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.4-1a7 7 0 002 1.2L10 21h4l.5-2.7a7 7 0 002-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" /></svg>);
export const PieIcon = () => (<svg {...base}><path d="M12 3v9h9" /><path d="M20.5 15A9 9 0 1112 3" /></svg>);
export const CameraIcon = () => (<svg {...base}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>);
export const ImageIcon = () => (<svg {...base}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M21 16l-5-5-8 8" /></svg>);
export const FileIcon = () => (<svg {...base}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" /></svg>);
export const ChevronIcon = () => (<svg {...base} width={20} height={20}><path d="M9 6l6 6-6 6" /></svg>);
export const PlusIcon = () => (<svg {...base} width={20} height={20}><path d="M12 5v14M5 12h14" /></svg>);
