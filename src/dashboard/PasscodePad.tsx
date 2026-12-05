import { useId, useRef, useState } from "react";
import { Delete } from "lucide-react";

type Props = {
  label: string;
  submit: (value: string) => Promise<void>;
  disabled?: boolean;
  newCode?: boolean;
};

export function PasscodePad({ label, submit, disabled, newCode }: Props) {
  const [digits, setDigits] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  async function enter(value: string) {
    if (sending.current || disabled || !/^[0-9]{0,4}$/.test(value)) return;
    setDigits(value);
    setError("");
    if (value.length < 4) return;
    sending.current = true;
    setWaiting(true);
    try {
      await submit(value);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      sending.current = false;
      setDigits("");
      setWaiting(false);
      input.current?.focus({ preventScroll: true });
    }
  }
  return (
    <div className="pin-pad" aria-busy={waiting}>
      <label htmlFor={id}>{label}</label>
      <div className="pin-display">
        <input
          ref={input}
          id={id}
          type="password"
          inputMode="none"
          maxLength={4}
          autoComplete={newCode ? "new-password" : "current-password"}
          readOnly={waiting || disabled}
          autoFocus
          value={digits}
          onChange={(e) => void enter(e.target.value)}
        />
        <div className="pin-dots" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i < digits.length ? "filled" : ""} />
          ))}
        </div>
      </div>
      <div className="pin-keys">
        {[
          "1",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "8",
          "9",
          "Clear",
          "0",
          "Delete",
        ].map((key) => (
          <button
            type="button"
            key={key}
            disabled={disabled || waiting}
            className={key.length > 1 ? "pin-action" : undefined}
            aria-label={key === "Delete" ? "Delete last digit" : key}
            onClick={() => {
              input.current?.focus({ preventScroll: true });
              void enter(
                key === "Clear"
                  ? ""
                  : key === "Delete"
                    ? digits.slice(0, -1)
                    : digits + key,
              );
            }}
          >
            {key === "Delete" ? <Delete size={19} aria-hidden="true" /> : key}
          </button>
        ))}
      </div>
      {error && (
        <p className="pin-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ChangePasscode({
  save,
}: {
  save: (code: string) => Promise<void>;
}) {
  const [first, setFirst] = useState("");
  return (
    <div className="pin-settings">
      <PasscodePad
        key={first ? "confirm" : "new"}
        newCode
        label={first ? "Confirm new passcode" : "New 4-digit passcode"}
        submit={async (code) => {
          if (!first) setFirst(code);
          else if (first === code) await save(code);
          else
            throw new Error(
              "The digits don’t match. Enter your new passcode again.",
            );
        }}
      />
      {first && (
        <button className="quiet" onClick={() => setFirst("")}>
          Start over
        </button>
      )}
    </div>
  );
}
