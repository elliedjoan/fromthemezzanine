import { useEffect, useRef, useId, type ReactNode } from "react";
import { X, Plus } from "lucide-react";
export function IconButton({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  close,
  className,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <IconButton label="Close" onClick={close}>
          <X />
        </IconButton>
      </header>
      {children}
    </dialog>
  );
}
export function QuickAdd({
  label,
  add,
}: {
  label: string;
  add: (text: string) => Promise<boolean>;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form
      className="quick"
      onSubmit={async (e) => {
        e.preventDefault();
        const el = ref.current!;
        const v = el.value.trim();
        if (v && (await add(v)) && el.value.trim() === v) el.value = "";
      }}
    >
      <Plus size={16} />
      <input
        ref={ref}
        aria-label={label}
        placeholder={label}
        maxLength={240}
        required
      />
      <button aria-label={"Save " + label.toLowerCase()} title="Add">
        ↵
      </button>
    </form>
  );
}
