const PATHS: Record<string, string> = {
  mark: '<rect x="2.5" y="2.5" width="27" height="27" rx="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 11.5l5 4.5-5 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 21h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};

const S = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';

const UI: Record<string, string> = {
  snow: `<path d="M10 3v14M3.94 6.5l12.12 7M3.94 13.5l12.12-7" ${S}/><path d="M8.2 4.2L10 6l1.8-1.8M8.2 15.8L10 14l1.8 1.8M3.9 9.2l2.5-.7-.7-2.5M14.3 14l-.7-2.5 2.5-.7M5.7 14l.7-2.5-2.5-.7M16.1 9.2l-2.5-.7.7-2.5" ${S}/>`,
  rain: `<path d="M6.2 11.5a3 3 0 0 1-.2-6 4.2 4.2 0 0 1 8-.4 3.2 3.2 0 0 1-.2 6.4z" ${S}/><path d="M7 14l-.8 2.6M10.4 14l-.8 2.6M13.8 14l-.8 2.6" ${S}/>`,
  hail: `<path d="M6.2 11a3 3 0 0 1-.2-6 4.2 4.2 0 0 1 8-.4 3.2 3.2 0 0 1-.2 6.4z" ${S}/><circle cx="6.6" cy="14.4" r="1" ${S}/><circle cx="10.2" cy="16.2" r="1" ${S}/><circle cx="13.6" cy="14.2" r="1" ${S}/>`,
  thunder: `<path d="M6.2 11.5a3 3 0 0 1-.2-6 4.2 4.2 0 0 1 8-.4 3.2 3.2 0 0 1-.2 6.4" ${S}/><path d="M10.8 9l-2.4 3.6h3.2L9.2 17" ${S}/>`,
  fog: `<path d="M4.3 9.9a3 3 0 0 1 1.7-5 4.2 4.2 0 0 1 8-.4 3.2 3.2 0 0 1 1.9 5.2" ${S}/><path d="M3 13h9.4M15.4 13H17M4.6 16.6h1.6M9.2 16.6h6.6" ${S}/>`,
  leaves: `<path d="M4.5 15.5C3.5 8.5 8 4 16.2 3.8 16.6 12 12 16.4 5.8 14.4" ${S}/><path d="M3.6 17c1.6-3.6 4.2-6.4 8-8.4M8 11.4l-.3-3M10.4 9.6l3 .4" ${S}/>`,
  blossom: `<path d="M10 9.2C8 7.4 8.2 4.4 9 3.2l1 .9 1-.9c.8 1.2 1 4.2-1 6M10.8 9.8c.9-2.6 3.8-3.4 5.2-2.9l-.5 1.3 1.1.7c-.9 1.1-3.6 2.4-5.8.9M10.5 10.9c2.7 0 4.4 2.5 4.3 3.9l-1.4-.1-.4 1.3c-1.4-.5-3.4-2.7-2.5-5.1M9.5 10.9c.9 2.4-1.1 4.6-2.5 5.1l-.4-1.3-1.4.1c-.1-1.4 1.6-3.9 4.3-3.9M9.2 9.8c-2.2 1.5-4.9.2-5.8-.9l1.1-.7L4 6.9c1.4-.5 4.3.3 5.2 2.9" ${S}/>`,
  fireflies: `<circle cx="6" cy="7" r="1.4" ${S}/><circle cx="13.5" cy="11" r="1.8" ${S}/><circle cx="7.5" cy="15" r="1" ${S}/><path d="M6 3.2v1M2.6 7h-.4M9.4 7h.6M13.5 6.4v1.2M17.4 8.6l-.6.5M13.5 14.8V16M9.6 11h-.2M18 11.8h-.6" ${S}/>`,
  aurora: `<path d="M2.8 12.6c2-3.6 4-3.6 5.4-1.6s3.4 1.8 4.8-.6 3-2.6 4.2-1.2" ${S}/><path d="M4.8 9V5.6M8 9.2V4.4M11.4 9.8V5.4M14.6 7V3.4M3 16.6h14" ${S}/>`,
  night: `<path d="M15.8 12.4A6.6 6.6 0 0 1 7.6 4.2a6.6 6.6 0 1 0 8.2 8.2z" ${S}/><path d="M13 3.2v2.6M11.7 4.5h2.6M16.6 7.6v1.6M15.8 8.4h1.6" ${S}/>`,
  lanterns: `<path d="M7.2 14.6C5.6 11.4 4.6 9.4 4.9 7 5.3 4.4 7.4 3.4 10 3.4s4.7 1 5.1 3.6c.3 2.4-.7 4.4-2.3 7.6z" ${S}/><path d="M10 11.2c1 .9.9 2 0 2-.9 0-1-1.1 0-2M8.4 17h3.2" ${S}/>`,
  campfire: `<path d="M10 3c.4 2.4 3.6 3.8 3.6 7a3.6 3.6 0 0 1-7.2 0c0-1.5.8-2.4 1.6-3.3.3 1 .8 1.5 1.4 1.7C9.6 6.6 9.2 4.8 10 3z" ${S}/><path d="M4 15l12 2.4M16 15L4 17.4" ${S}/>`,
  meadow: `<circle cx="8" cy="7" r="1.1" ${S}/><path d="M8 5.9V3M8.8 6.2l2-2M9.1 7H12M7.2 6.2l-2-2M6.9 7H4M7.2 7.8L5.4 9.6M8.8 7.8l1.8 1.8M8 8.1c0 3 .3 6 1.2 8.9M14.6 17c-.2-2.2.2-4 1.4-5.6M3.6 17c.2-1.4 0-2.4-.6-3.4" ${S}/>`,
  desert: `<path d="M2.6 16.6c2.6-2 4.8-2 7.4-.6s5 1.200 7.400-.8M9.400 14.200V4.800a1.400 1.400 0 0 1 2.800 0v9.800" ${S}/><path d="M9.400 10.600H7.800A1.400 1.400 0 0 1 6.400 9.200V8M12.200 9h1.600a1.400 1.400 0 0 0 1.400-1.400V6.600" ${S}/>`,
  sea: `<path d="M3.400 10c2.400-3.600 7-4.600 10.200 0-3.200 4.600-7.800 3.600-10.200 0zM13.600 10l3.200-2.600v5.200z" ${S}/><circle cx="6.800" cy="9.200" r=".4" ${S}/><path d="M9 3.400h.01M12.400 4.600h.01M10.600 16.400h.01" ${S}/>`,
  bubbles: `<circle cx="8" cy="11.400" r="4.800" ${S}/><circle cx="14.800" cy="5.400" r="2.200" ${S}/><path d="M5.600 10.400c.3-1 .9-1.600 1.800-1.900M15.800 13.400h.01M14.600 16h.01" ${S}/>`,
  none: `<circle cx="10" cy="10" r="6.5" ${S}/><path d="M5.4 5.4l9.2 9.2" ${S}/>`,
  auto: `<circle cx="8" cy="8" r="2.9" ${S}/><path d="M8 2.2v.9M3.9 3.9l.6.6M2.2 8h.9M3.9 12.1l.6-.6M12.1 3.9l-.6.6" ${S}/><path d="M9.6 16.9c-1.2-4.2 1.6-7.2 7.6-7.1.2 5.4-2.6 8-6.5 6.6M8.6 18.2c1-2.3 2.6-4 5-5.2" ${S}/>`,
  place: `<path d="M10 17.4c3.5-3.7 5.2-6.4 5.2-8.8a5.2 5.2 0 0 0-10.4 0c0 2.4 1.7 5.1 5.2 8.8z" ${S}/><circle cx="10" cy="8.5" r="1.9" ${S}/>`,
  sidebar: `<rect x="3" y="4" width="14" height="12" rx="2.5" ${S}/><path d="M8 4v12" ${S}/>`,
  panelRight: `<rect x="3" y="4" width="14" height="12" rx="2.5" ${S}/><path d="M12 4v12" ${S}/>`,
  search: `<circle cx="9" cy="9" r="5" ${S}/><path d="M13 13l3.5 3.5" ${S}/>`,
  plus: `<path d="M10 4v12M4 10h12" ${S}/>`,
  chat: `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h7A2.5 2.5 0 0 1 16 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3h0A2.5 2.5 0 0 1 4 10.5z" ${S}/>`,
  terminal: `<rect x="3" y="4" width="14" height="12" rx="2.5" ${S}/><path d="M6.5 8l2.5 2-2.5 2M10.5 12.5h3" ${S}/>`,
  projects: `<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h3l1.5 1.5h6.5A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z" ${S}/>`,
  artifacts: `<circle cx="7" cy="7" r="3" ${S}/><rect x="11" y="4" width="5.5" height="5.5" rx="1" ${S}/><path d="M7 11.5l3.5 5h-7z" ${S}/><path d="M11.5 12h5M11.5 15h5" ${S}/>`,
  clock: `<circle cx="10" cy="10" r="6.5" ${S}/><path d="M10 6.5V10l2.5 1.5" ${S}/>`,
  activity: `<path d="M3 10h3l2-5 4 10 2-5h3" ${S}/>`,
  share: `<path d="M10 12V3.5M6.5 7L10 3.5 13.5 7" ${S}/><path d="M4.5 11v3.5A1.5 1.5 0 0 0 6 16h8a1.5 1.5 0 0 0 1.5-1.5V11" ${S}/>`,
  devices: `<rect x="2.5" y="4" width="10" height="8" rx="1.5" ${S}/><path d="M5.5 15h4" ${S}/><rect x="13" y="7" width="4.5" height="9" rx="1.2" ${S}/>`,
  customize: `<path d="M4 6h7M14 6h2M4 14h2M9 14h7" ${S}/><circle cx="12.5" cy="6" r="1.5" ${S}/><circle cx="7.5" cy="14" r="1.5" ${S}/>`,
  chevronRight: `<path d="M8 5l5 5-5 5" ${S}/>`,
  chevronLeft: `<path d="M12 5l-5 5 5 5" ${S}/>`,
  chevronsLeft: `<path d="M10 5l-5 5 5 5M15 5l-5 5 5 5" ${S}/>`,
  compress: `<path d="M6 3.5L10 7.5l4-4M6 16.5l4-4 4 4M4 10h12" ${S}/>`,
  chevronDown: `<path d="M5.5 8l4.5 4.5L14.5 8" ${S}/>`,
  more: `<circle cx="5" cy="10" r="1" fill="currentColor"/><circle cx="10" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/>`,
  settings: '<path fill="currentColor" stroke="none" d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>',
  mic: `<rect x="7.5" y="3" width="5" height="9" rx="2.5" ${S}/><path d="M5 9.5a5 5 0 0 0 10 0M10 14.5V17" ${S}/>`,
  send: `<path d="M10 15.5V5M5.5 9.5L10 5l4.5 4.5" ${S}/>`,
  stop: `<rect x="6" y="6" width="8" height="8" rx="1.5" fill="currentColor"/>`,
  paperclip: `<path d="M15.5 9.5l-5.8 5.8a3.5 3.5 0 0 1-5-5l6.3-6.3a2.3 2.3 0 0 1 3.3 3.3l-6.2 6.2a1.2 1.2 0 0 1-1.7-1.7l5.6-5.6" ${S}/>`,
  skills: `<path d="M10 3l1.8 4.2L16 9l-4.2 1.8L10 15l-1.8-4.2L4 9l4.2-1.8z" ${S}/>`,
  plug: `<path d="M7.5 3v3.5M12.5 3v3.5M5.5 6.5h9v2.5a4.5 4.5 0 0 1-9 0zM10 13.5V17" ${S}/>`,
  plugin: `<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6H8a2 2 0 1 1 4 0h2.5A1.5 1.5 0 0 1 16 7.5V10a2 2 0 1 0 0 4v1.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5z" ${S}/>`,
  research: `<circle cx="8.5" cy="8.5" r="4.5" ${S}/><path d="M12 12l4 4M6.5 8.5h4M8.5 6.5v4" ${S}/>`,
  check: `<path d="M5 10.5l3.2 3.2L15 7" ${S}/>`,
  close: `<path d="M5.5 5.5l9 9M14.5 5.5l-9 9" ${S}/>`,
  pin: `<path d="M8 3.5h4l-.5 4 2.5 2.5H6l2.5-2.5zM10 10v6.5" ${S}/>`,
  arrowDown: `<path d="M10 4.5V15M5.5 10.5L10 15l4.5-4.5" ${S}/>`,
  shield: `<path d="M10 3l6 2.5v4c0 3.8-2.6 6.4-6 7.5-3.4-1.1-6-3.7-6-7.5v-4z" ${S}/>`,
  file: `<path d="M6 3h5.5L15 6.5V16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" ${S}/><path d="M11 3v4h4" ${S}/>`,
  globe: `<circle cx="10" cy="10" r="6.5" ${S}/><path d="M3.5 10h13M10 3.5c2 2 2 11 0 13M10 3.5c-2 2-2 11 0 13" ${S}/>`,
  filter: `<path d="M4 6h12M6.5 10h7M9 14h2" ${S}/>`,
  pencil: `<path d="M12.5 4.5l3 3L8 15H5v-3z" ${S}/>`,
  trash: `<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6" ${S}/>`,
  copy: `<rect x="7" y="7" width="9" height="9" rx="1.5" ${S}/><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" ${S}/>`,
  retry: `<path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9M15.5 4v3.5H12" ${S}/>`,
  key: `<circle cx="7" cy="12" r="3" ${S}/><path d="M9.2 9.8L16 3M13.5 5.5l2 2M12 7l1.5 1.5" ${S}/>`,
  user: `<circle cx="10" cy="7" r="3" ${S}/><path d="M4.5 16.5a5.5 5.5 0 0 1 11 0" ${S}/>`,
  hide: `<path d="M5 8l5 5 5-5" ${S}/><path d="M4.5 16h11" ${S}/>`,
  palette: `<path d="M10 3a7 7 0 1 0 0 14c1 0 1.5-.7 1.5-1.4 0-1.2-1-1.6-1-2.6 0-.8.7-1.5 1.5-1.5H14a3 3 0 0 0 3-3C17 5.5 14 3 10 3z" ${S}/><circle cx="6.5" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="6" r="1" fill="currentColor"/><circle cx="12.5" cy="6.5" r="1" fill="currentColor"/>`,
  outputs: `<path d="M6 3h5.5L15 6.5V16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" ${S}/><path d="M8 10h4M8 13h4" ${S}/>`,
  external: `<path d="M11.5 4H16v4.5M16 4l-7 7" ${S}/><path d="M14 11.5V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5" ${S}/>`,
  download: `<path d="M10 3.5v9M6 9l4 4 4-4" ${S}/><path d="M4 16.5h12" ${S}/>`,
  folder: `<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h3.2l1.6 1.8h6.2A1.5 1.5 0 0 1 17 8.3v6.2a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z" ${S}/>`,
  comment: `<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v6a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3h0A1.5 1.5 0 0 1 4 11.5z" ${S}/><path d="M7.5 7.5h5M7.5 10h3" ${S}/>`,
  back: `<path d="M12 5l-5 5 5 5" ${S}/>`,
  play: `<path d="M7 4.5v11l9-5.5z" fill="currentColor"/>`,
  wave: `<path d="M3 10h1.5M6 7v6M9 4.5v11M12 7.5v5M15 6v8M17 9v2" ${S}/>`,
  capMin: `<path d="M5.5 10h9" ${S}/>`,
  capMax: `<rect x="5.5" y="5.5" width="9" height="9" rx="1" ${S}/>`,
  capRestore: `<rect x="5.5" y="7.5" width="7" height="7" rx="1" ${S}/><path d="M7.5 7.5V5.5h7v7h-2" ${S}/>`,
};

export type UiIcon = keyof typeof UI;

export function ui(name: UiIcon, size = 18): string {
  const box = name === 'settings' ? 24 : 20;
  return `<svg class="ft-ico" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false">${UI[name] ?? ''}</svg>`;
}

export function icon(name: keyof typeof PATHS, size = 16, viewBox = 32): string {
  const body = PATHS[name] ?? '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${viewBox} ${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
}
