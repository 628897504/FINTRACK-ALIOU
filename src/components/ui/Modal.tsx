import { X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fintrack-modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[92vh] overflow-y-auto rounded-t-2xl border border-[#DCE3DF] bg-white shadow-xl sm:rounded-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#D0D9D4] sm:hidden" aria-hidden="true" />
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#E7ECE9] bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 id="fintrack-modal-title" className="text-base font-semibold text-[#111C16]">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 text-xs text-[#5B6B62]">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#5B6B62] transition-colors hover:bg-[#F1F5F2] hover:text-[#111C16]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  destructive = true,
  busy = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <p className="text-sm leading-relaxed text-[#3E4F45]">{message}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="min-h-[44px] rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm font-medium text-[#2A3931] transition-colors hover:bg-[#F4F6F5] disabled:opacity-60"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
            destructive
              ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
              : 'bg-[#0B4D2C] hover:bg-[#072E1B]'
          }`}
        >
          {busy ? 'Traitement...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function BrandLogo({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/WhatsApp_Image_2026-12-28_at_11.49.12_93ad873a.jpeg"
      alt="Logo FINTRACK – Mon Budget Personnel"
      referrerPolicy="no-referrer"
      className={`${className} rounded-xl object-cover bg-[#05140C]`}
    />
  );
}
