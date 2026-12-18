import React from 'react';

const icons = {
  search: <><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/></>,
  chat: <path d="M7 18H4l-1 3V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7ZM8 9h8m-8 4h5"/>,
  envelope: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></>,
  truck: <><path d="M3 16V5h11v11H8m6-8h4l4 5v3h-2m-6 0h2"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></>,
  pen: <path d="m13 6 5 5M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16l-1 5Z"/> ,
  tap: <path d="M5 10a3 3 0 0 1 0 4m4-7a8 8 0 0 1 0 10M13 4a12 12 0 0 1 0 16m4-18a16 16 0 0 1 0 20"/>,
  bag: <path d="M4 8h16l1 13H3zM8 10V6a4 4 0 0 1 8 0v4M10 15h4"/>,
  forward: <path d="M3 12h17m-7-7 7 7-7 7"/> ,
  keychain: <>
    <circle cx="7.25" cy="7.25" r="5"/>
    <path d="m9.5 9.5 4 4M10 15l5-5h2l5 5-7 7-5-5z"/>
    <circle cx="14" cy="14" r=".7" fill="currentColor" stroke="none"/>
  </>,
  gift: <>
    <rect x="2" y="8" width="20" height="4" rx="1"/>
    <path d="M4 12v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8M12 8v13M12 8C12 2 5 1 5 5c0 3 4 3 7 3Zm0 0c0-6 7-7 7-3 0 3-4 3-7 3Z"/>
  </>,
  model: <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>,
  chevron: <path d="m6 9 6 6 6-6" strokeWidth="2.3"/>
};

export default function GiftIcon({name}) {
  return <svg aria-hidden="true" focusable="false" width="19" height="19" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    className="sn-gift-icon">{icons[name]}</svg>;
}
