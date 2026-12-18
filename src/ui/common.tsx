import { useEffect, useId, useRef, type ReactNode } from 'react';

/** 쉼표·공백을 허용해 숫자로 변환. 빈 값/잘못된 값은 null */
export function parseNum(s: string): number | null {
  const t = s.replace(/[,\s원주]/g, '');
  if (t === '') return null;
  if (!/^-?\d*\.?\d*$/.test(t)) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/** 입력 중 숫자에 천 단위 쉼표를 붙인다 (소수점 유지) */
export function formatNumInput(s: string): string {
  const t = s.replace(/[^\d.]/g, '');
  if (!t) return '';
  const [int, ...rest] = t.split('.');
  const intFmt = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest.length ? `${intFmt || '0'}.${rest.join('')}` : intFmt;
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.modal-close)');
    first?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({
  title,
  message,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            취소
          </button>
          <button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="confirm-msg">{message}</p>
    </Modal>
  );
}

export function Field({
  label,
  value,
  onChange,
  error,
  hint,
  suffix,
  numeric,
  type = 'text',
  placeholder,
  maxLength,
  required,
  noCommas,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: ReactNode;
  suffix?: string;
  numeric?: boolean;
  type?: string;
  placeholder?: string;
  maxLength?: number;
  required?: boolean;
  /** 숫자 칸이지만 쉼표를 붙이지 않음 (계좌번호 등) */
  noCommas?: boolean;
}) {
  const id = useId();
  const commas = numeric && !noCommas;
  const msgId = id + '-msg';
  return (
    <div className={'field' + (error ? ' has-error' : '')}>
      <label htmlFor={id}>
        {label}
        {required && <span className="req" aria-hidden="true"> *</span>}
      </label>
      <div className="input-wrap">
        <input
          id={id}
          type={type}
          inputMode={numeric ? 'decimal' : undefined}
          autoComplete="off"
          value={commas ? formatNumInput(value) : value}
          placeholder={placeholder}
          maxLength={maxLength}
          required={required}
          aria-invalid={!!error}
          aria-describedby={error || hint ? msgId : undefined}
          onChange={(e) => onChange(commas ? formatNumInput(e.target.value) : e.target.value)}
          className={numeric ? 'num' : undefined}
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </div>
      {error ? (
        <p id={msgId} className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
