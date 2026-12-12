import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
export function Modal({title, children, close}: {title: string; children: ReactNode; close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={e => {e.preventDefault(); close();}}>
    <div className="dialog-head between"><h2>{title}</h2><button type="button" className="icon" onClick={close} aria-label="Cerrar"><X size={20}/></button></div>
    <div className="dialog-content">{children}</div>
  </dialog>;
}
export const shortDate = (iso: string) => new Intl.DateTimeFormat('es-MX', {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(iso));

