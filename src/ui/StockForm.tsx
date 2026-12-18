import { useState } from 'react';
import { addStock, updateStock } from '../core/store';
import type { Stock } from '../core/types';
import { useStore } from '../useAppData';
import { Field, Modal } from './common';

export function StockForm({ stock, onClose, onSaved }: { stock?: Stock; onClose: () => void; onSaved?: (id: string) => void }) {
  const { data, apply, showToast } = useStore();
  const [name, setName] = useState(stock?.name ?? '');
  const [code, setCode] = useState(stock?.code ?? '');
  const [memo, setMemo] = useState(stock?.memo ?? '');
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const nameErr = !name.trim() ? '종목명을 입력해 주세요.' : null;
  const dup = data.stocks.some((s) => s.id !== stock?.id && s.name.trim() === name.trim());

  const submit = () => {
    setTouched(true);
    if (nameErr) return;
    let newId = stock?.id ?? '';
    const e = apply((d) => {
      if (stock) return updateStock(d, stock.id, { name, code, memo });
      const r = addStock(d, { name, code, memo });
      newId = r.stock.id;
      return r.data;
    });
    if (e) return setErr(e);
    showToast(stock ? '종목을 수정했어요' : '종목을 추가했어요');
    onClose();
    onSaved?.(newId);
  };

  return (
    <Modal
      title={stock ? '종목 수정' : '종목 추가'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            취소
          </button>
          <button className="btn primary" onClick={submit}>
            {stock ? '수정' : '추가'}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field
          label="종목명"
          required
          value={name}
          onChange={setName}
          maxLength={40}
          placeholder="예: 예시전자"
          error={touched ? nameErr : null}
          hint={dup ? '같은 이름의 종목이 이미 있어요. 계좌별로 나눠 관리한다면 그대로 추가해도 됩니다.' : undefined}
        />
        <Field label="종목코드 (선택)" value={code} onChange={setCode} maxLength={20} placeholder="예: 005930" />
        <Field label="메모 (선택)" value={memo} onChange={setMemo} maxLength={100} placeholder="예: 연금계좌" />
        {err && <p className="form-error" role="alert">{err}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
