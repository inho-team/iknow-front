import { useState, useRef } from 'react';
import { Button, ErrorState } from '@inho-team/iknow-ui';
import { Drawer } from '@inho-team/iknow-ui/dialog';
import { draft, type Draft, type Row } from './contract';
import { details } from './client';
export type Conflict = { mine: Draft; latest: Row; tag: string };
type Props = {
  row?: Row;
  tag: string;
  save: (data: Draft, token: string) => Promise<void>;
  conflict?: Conflict;
  reload: () => void;
  busy: boolean;
  error: string;
};
export function Editor(props: Props) {
  const [open, set] = useState(false);
  const [step, advance] = useState(0);
  const [data, update] = useState<Draft>(
    props.row ?? { title: '', currency: 'KRW', category: '', amountMinor: 0, evidence: '' }
  );
  const token = useRef({ payload: '', key: '' });
  function submit() {
    const input = draft.parse(data);
    const payload = JSON.stringify(input);
    if (token.current.payload !== payload) token.current = { payload, key: crypto.randomUUID() };
    void props.save(input, props.row ? props.tag : token.current.key);
  }
  return (
    <>
      <Button onClick={() => set(true)}>{props.row ? '초안 수정' : '새 요청'}</Button>
      <Drawer
        title="구매 요청 작성"
        open={open}
        onClose={() => {
          if (!props.busy) set(false);
        }}
      >
        <form
          className="iknow-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (step === 2) submit();
            else advance(step + 1);
          }}
        >
          <p role="status">{step + 1} / 3</p>
          {step === 0 && <Amount data={data} update={update} />}
          {step === 1 && <Evidence data={data} update={update} />}
          {step === 2 && <p>내 입력 · {details(data)}</p>}
          {props.error && <ErrorState>{props.error}</ErrorState>}
          {props.conflict && <ConflictView {...props} conflict={props.conflict} />}
          {step > 0 && (
            <Button disabled={props.busy} onClick={() => advance(step - 1)}>
              이전
            </Button>
          )}
          {!props.conflict && (
            <Button type="submit" disabled={props.busy}>
              {step === 2 ? '저장' : '다음'}
            </Button>
          )}
        </form>
      </Drawer>
    </>
  );
}
function ConflictView({ conflict, busy, save, reload }: Props & { conflict: Conflict }) {
  return (
    <section>
      <h2>최신본과 비교</h2>
      <p>서버 · {details(conflict.latest)}</p>
      <Button disabled={busy} onClick={reload}>
        최신본 다시 불러오기
      </Button>
      {conflict.latest.status === 'DRAFT' && (
        <Button disabled={busy} onClick={() => void save(conflict.mine, conflict.tag)}>
          내 입력 유지 후 다시 저장
        </Button>
      )}
    </section>
  );
}

function Amount({ data, update }: { data: Draft; update: (next: Draft) => void }) {
  return (
    <>
      <label>
        금액 (최소 단위)
        <input
          className="iknow-ui-input"
          type="number"
          min="1"
          max="9007199254740991"
          value={data.amountMinor || ''}
          required
          onChange={(e) => update({ ...data, amountMinor: Number(e.target.value) })}
        />
      </label>
      <label>
        통화
        <input
          className="iknow-ui-input"
          required
          pattern="[A-Z]{3}"
          value={data.currency}
          onChange={(e) => update({ ...data, currency: e.target.value })}
        />
      </label>
      <label>
        항목
        <input
          className="iknow-ui-input"
          maxLength={64}
          pattern=".*\S.*"
          required
          value={data.category}
          onChange={(e) => update({ ...data, category: e.target.value })}
        />
      </label>
    </>
  );
}

function Evidence({ data, update }: { data: Draft; update: (next: Draft) => void }) {
  return (
    <>
      <label>
        제목
        <input
          className="iknow-ui-input"
          maxLength={160}
          pattern=".*\S.*"
          required
          value={data.title}
          onChange={(e) => update({ ...data, title: e.target.value })}
        />
      </label>
      <label>
        증빙 설명
        <textarea
          className="iknow-ui-input"
          maxLength={2000}
          value={data.evidence}
          onChange={(e) => update({ ...data, evidence: e.target.value })}
        />
      </label>
    </>
  );
}
