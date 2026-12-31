'use client';

import { memberPattern } from '@inho-team/iknow-front/ids';
import Link from 'next/link';
import { Button, Panel, TextField, EmptyState, ErrorState } from '@inho-team/iknow-ui';

const roles = { admin: '관리자', editor: '편집자', viewer: '조회자' };

import { login, refresh, request, useAccount } from './use-account';

function memberName(data: FormData) {
  const value = data.get('username');
  return typeof value === 'string' ? value : '';
}

export function Account() {
  const { state, setState, view, teams, registering, busy, message, failure, fields, run, submit } = useAccount();
  return (
    <div aria-busy={busy}>
      <div className="account-title">
        <h1>{teams ? '내 조직' : registering ? '계정 만들기' : '로그인'}</h1>
        {teams && (
          <button
            className="account-link"
            disabled={busy}
            onClick={() =>
              window.confirm('로그아웃할까요?') &&
              void run(async () => {
                await request('session', 'DELETE');
                return { view: login };
              })
            }
          >
            로그아웃
          </button>
        )}
      </div>
      {failure && <ErrorState>{failure}</ErrorState>}
      {state.status === 'error' && state.retryLookup && (
        <Button onClick={() => setState({ status: 'lookup', view: login })}>다시 시도</Button>
      )}
      <p role="status" aria-live="polite">
        {message || (busy ? '확인하고 있습니다.' : '')}
      </p>
      {teams ? (
        <>
          {teams.length === 0 && (
            <EmptyState title="아직 참여한 조직이 없습니다." description="아래에서 첫 조직을 만들어 보세요." />
          )}
          {teams.map((team) => (
            <Panel key={team.id}>
              <div className="account-title">
                <h2>{team.name}</h2>
                <span>{roles[team.role]}</span>
              </div>
              {team.role === 'admin' && (
                <details>
                  <summary>구성원 권한 관리</summary>
                  <form
                    onSubmit={(event) =>
                      submit(event, async (data) => {
                        const role = data.get('role');
                        const path = 'organizations/' + team.id + '/members/' + encodeURIComponent(memberName(data));
                        await request(path, 'PUT', { role });
                        return { view, message: '구성원 권한을 변경했습니다.' };
                      })
                    }
                  >
                    <TextField
                      label="구성원 아이디"
                      id={'member-' + team.id}
                      error={fields['member-' + team.id]}
                      name="username"
                      required
                      pattern={memberPattern}
                    />
                    <label>
                      권한
                      <select
                        name="role"
                        id={'role-' + team.id}
                        aria-invalid={!!fields['role-' + team.id]}
                        aria-describedby={fields['role-' + team.id] ? 'role-error-' + team.id : undefined}
                      >
                        <option value="viewer">조회자</option>
                        <option value="editor">편집자</option>
                      </select>
                    </label>
                    {fields['role-' + team.id] && <p id={'role-error-' + team.id}>{fields['role-' + team.id]}</p>}
                    <Button type="submit" disabled={busy}>
                      권한 변경
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={(event) => {
                        const form = event.currentTarget.form;
                        if (!form?.reportValidity()) return;
                        const username = memberName(new FormData(form));
                        if (!window.confirm(username + ' 사용자를 ' + team.name + ' 조직에서 제외할까요?')) return;
                        void run(async () => {
                          await request(
                            'organizations/' + team.id + '/members/' + encodeURIComponent(username),
                            'DELETE'
                          );
                          return { view, message: '구성원을 조직에서 제외했습니다.' };
                        }, form);
                      }}
                    >
                      조직에서 제외
                    </Button>
                  </form>
                </details>
              )}
            </Panel>
          ))}
          <Panel>
            <form
              onSubmit={(event) =>
                submit(event, async (data) => {
                  await request('organizations', 'POST', { name: data.get('name') });
                  return refresh();
                })
              }
            >
              <TextField id="team" error={fields.team} label="새 조직 이름" name="name" required maxLength={100} />
              <Button type="submit" disabled={busy}>
                조직 만들기
              </Button>
            </form>
          </Panel>
        </>
      ) : (
        <Panel>
          <form
            method="post"
            onSubmit={(event) =>
              submit(event, async (data) => {
                const values = { username: data.get('username'), password: data.get('password') };
                if (registering) {
                  await request('accounts', 'POST', values);
                  return { view: login, message: '계정을 만들었습니다. 로그인해 주세요.' };
                } else {
                  await request('session', 'POST', values);
                  return refresh();
                }
              })
            }
          >
            <TextField
              id="username"
              error={fields.username}
              name="username"
              label="아이디"
              autoComplete="username"
              required
              pattern={memberPattern}
              hint="영문 소문자, 숫자, 밑줄과 하이픈을 사용해 3~64자로 입력하세요."
            />
            <TextField
              id="password"
              error={fields.password}
              name="password"
              type="password"
              label="비밀번호"
              required
              autoComplete={registering ? 'new-password' : 'current-password'}
              minLength={12}
              maxLength={256}
              hint="12~256자로 입력하세요."
            />
            {registering && (
              <div>
                <Link prefetch={false} href="/terms">
                  이용약관
                </Link>{' '}
                ·{' '}
                <Link prefetch={false} href="/privacy">
                  개인정보 처리방침
                </Link>
                <label>
                  <input type="checkbox" required /> 이용약관과 개인정보 수집·이용에 동의합니다.
                </label>
              </div>
            )}
            <Button disabled={busy} type="submit">
              {registering ? '가입하기' : '로그인'}
            </Button>
          </form>
          <button
            className="account-link"
            disabled={busy}
            onClick={() => {
              setState({ status: 'success', view: registering ? login : { kind: 'register' } });
            }}
          >
            {registering ? '로그인으로 돌아가기' : '계정 만들기'}
          </button>
        </Panel>
      )}
    </div>
  );
}
