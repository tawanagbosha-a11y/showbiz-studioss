import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-xs border-2 border-line bg-navy px-4 py-3 text-base text-mist placeholder:text-muted/70 " +
  "transition-colors hover:border-cobalt focus:border-electric focus:outline-none focus-visible:outline-none " +
  "focus:ring-4 focus:ring-electric/30 aria-[invalid=true]:border-danger";

type FieldProps = { label: string; hint?: string; error?: string; required?: boolean; className?: string };

function FieldShell({
  id, label, hint, error, required, className, children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ice">
        {label} {required && <span className="text-sky" aria-hidden>*</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">{error}</p>}
    </div>
  );
}

function aria(id: string, hint?: string, error?: string) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

// 16px font on inputs stops iOS zooming in when the field is tapped.
export function Input({ label, hint, error, required, className, ...rest }: FieldProps & ComponentProps<"input">) {
  const id = useId();
  return (
    <FieldShell {...{ id, label, hint, error, required, className }}>
      <input id={id} required={required} className={control} {...aria(id, hint, error)} {...rest} />
    </FieldShell>
  );
}

export function Textarea({ label, hint, error, required, className, ...rest }: FieldProps & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <FieldShell {...{ id, label, hint, error, required, className }}>
      <textarea id={id} rows={4} required={required} className={cn(control, "resize-y")} {...aria(id, hint, error)} {...rest} />
    </FieldShell>
  );
}

export function Select({
  label, hint, error, required, className, options, ...rest
}: FieldProps & ComponentProps<"select"> & { options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <FieldShell {...{ id, label, hint, error, required, className }}>
      <select id={id} required={required} className={cn(control, "appearance-none bg-[length:12px] bg-[right_1rem_center] bg-no-repeat pr-10")}
        style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'><path d='M1 1l5 5 5-5' stroke='%238dbbff' stroke-width='2' fill='none'/></svg>\")" }}
        {...aria(id, hint, error)} {...rest}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

export function Checkbox({ label, className, ...rest }: { label: ReactNode } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <input id={id} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-electric" {...rest} />
      <label htmlFor={id} className="text-sm text-mist">{label}</label>
    </div>
  );
}
