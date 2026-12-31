import { BffError, readBffJson } from '@inho-team/iknow-front/browser';
import { OrganizationsSchema, type Organization } from '@inho-team/iknow-front/contracts';
import { useEffect, useState, type FormEvent } from 'react';
const reasons: Record<string, string> = {
  USERNAME_TAKEN: '이미 사용 중인 아이디입니다.',
  VALIDATION_FAILED: '입력한 내용을 확인해 주세요.',
  MEMBER_NOT_FOUND: '구성원을 찾을 수 없습니다.',
  REGISTRATION_CLOSED: '현재 가입이 닫혀 있습니다.',
  BFF_TIMEOUT: '응답 시간이 초과됐습니다.',
  BFF_NETWORK: '네트워크 연결을 확인해 주세요.'
};

type View = { kind: 'login' | 'register' } | { kind: 'teams'; teams: Organization[] };
type AccountState =
  | { status: 'lookup' | 'loading'; view: View }
  | { status: 'success'; view: View; message?: string }
  | {
      status: 'error';
      view: View;
      error: BffError;
      retryLookup?: true;
      failure: string;
      fields: Record<string, string>;
    };
type Outcome = { view: View; message?: string };

export function request(path: string, method: 'POST' | 'PUT' | 'DELETE', json?: object) {
  return readBffJson('/api/v1/' + path, () => undefined, fetch, { method, json, timeoutMs: 10000 });
}

export async function refresh(): Promise<Outcome> {
  const teams = await readBffJson(
    '/api/v1/organizations',
    (body) => {
      const result = OrganizationsSchema.safeParse(body);
      if (!result.success) throw new BffError('BFF_JSON', 'Invalid organization list.');
      return result.data;
    },
    fetch,
    { timeoutMs: 10000 }
  );
  return { view: { kind: 'teams', teams } };
}

export const login = { kind: 'login' } as const;

export function useAccount() {
  const [state, setState] = useState<AccountState>({ status: 'lookup', view: login });
  const { view } = state;
  const teams = view.kind === 'teams' ? view.teams : null;
  const registering = view.kind === 'register';
  const lookup = state.status === 'lookup';
  const busy = lookup || state.status === 'loading';
  const message = state.status === 'success' ? state.message : '';
  const failure = state.status === 'error' ? state.failure : '';
  const fields: Record<string, string> = state.status === 'error' ? state.fields : {};

  useEffect(() => {
    if (state.status === 'error') document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  useEffect(() => {
    if (!lookup) return;
    let active = true;
    refresh()
      .then((result) => {
        if (active) setState({ status: 'success', ...result });
      })
      .catch((error) => {
        if (!active) return;
        if (!(error instanceof BffError)) throw error;
        setState(
          error.status === 401
            ? { status: 'success', view: login }
            : {
                status: 'error',
                view: login,
                error,
                fields: {},
                retryLookup: true,
                failure: reasons[error.code] ?? '조직 목록을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.'
              }
        );
      });
    return () => {
      active = false;
    };
  }, [lookup]);

  async function run(action: () => Promise<Outcome>, form?: HTMLFormElement) {
    if (busy) return;
    setState({ status: 'loading', view });
    try {
      const result = await action();
      form?.reset();
      setState({ status: 'success', ...result });
    } catch (error) {
      if (!(error instanceof BffError)) throw error;
      const { status } = error;
      const fallback: Record<number, string> = {
        401: '로그인 정보를 확인해 주세요.',
        403: '이 작업을 할 권한이 없습니다.',
        404: registering ? '현재 가입이 닫혀 있습니다.' : '대상을 찾을 수 없습니다.',
        409: registering ? '이미 사용 중인 아이디입니다.' : '이 계정의 권한은 변경할 수 없습니다.',
        429: error.retryAfter ? error.retryAfter + '초 후 다시 시도해 주세요.' : '잠시 후 다시 시도해 주세요.'
      };
      const code = error.problem?.code ?? error.code;
      const description = reasons[code] ?? fallback[status ?? 0] ?? '요청을 처리하지 못했습니다. 다시 시도해 주세요.';
      const invalid: Record<string, string> = {};
      for (const item of error.problem?.errors ?? []) {
        const input = form?.elements.namedItem(item.field);
        if (input instanceof HTMLElement && input.id) {
          const hints: Record<string, string> = {
            username: '영문 소문자, 숫자, 밑줄과 하이픈으로 3~64자를 입력해 주세요.',
            password: '비밀번호를 12~256자로 입력해 주세요.',
            name: '조직 이름을 1~100자로 입력해 주세요.',
            role: '조회자 또는 편집자를 선택해 주세요.'
          };
          invalid[input.id] = hints[item.field] ?? '입력값을 확인해 주세요.';
        }
      }
      setState({ status: 'error', view: status === 401 ? login : view, error, failure: description, fields: invalid });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<Outcome>) {
    event.preventDefault();
    const form = event.currentTarget;
    void run(() => action(new FormData(form)), form);
  }

  return { state, setState, view, teams, registering, busy, message, failure, fields, run, submit };
}
