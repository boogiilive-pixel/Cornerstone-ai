import { useEffect } from 'react';

/* The Digital Card is now the hologram card, a standalone page in public/card/.
   Opening /digitalcard (menu, footer or the printed QR code) sends the visitor there. */
export default function NameCard() {
  useEffect(() => {
    window.location.replace('/card/index.html');
  }, []);
  return <div style={{ position: 'fixed', inset: 0, background: '#05090b' }} />;
}
