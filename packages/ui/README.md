# @inho-team/iknow-ui

## UI 0.3.0 후보의 공통 컴포넌트

`@inho-team/iknow-ui/styles.css` 다음에 `@inho-team/iknow-ui/components.css`를 한 번 가져옵니다. 간격과 색은 `--iknow-*` 토큰으로 설정합니다. 브라우저의 모달, 선택, 키보드 동작을 활용해 별도의 헤드리스 런타임 의존성 없이 구현했습니다.

| 서브패스 | 용도와 주요 속성 | 접근성 및 사용 시 주의점 |
| --- | --- | --- |
| `/layout` | Stack, Grid, Container의 gap과 width | 토큰 간격과 page 또는 panel 폭을 사용합니다. |
| `/table` | DataTable의 columns, rows, rowKey, filters, actions, sort, onSort, nextCursor, onMore | caption을 지정하고 정렬 시 커서를 초기화합니다. numeric 열은 우측 정렬합니다. |
| `/dialog` | Dialog, ConfirmDialog, Drawer의 open과 onClose | 트리거를 유지해 닫을 때 초점을 돌려줍니다. ConfirmDialog에서 대상과 동작을 명시하고 삭제에 critical을 사용합니다. |
| `/tabs` | Tabs의 items, value, onChange | 화살표와 Home, End로 이동합니다. 주소와 동기화할 때 value를 쿼리에서 읽고 onChange에서 갱신합니다. |
| `/select` | Select의 label과 네이티브 option | 일반 목록과 타이핑 탐색은 네이티브 선택을 사용합니다. 원격 검색이나 복합 선택은 별도의 콤보박스 설계가 필요합니다. |
| `/toast` | Toast의 items, onDismiss, duration | 최근 3건만 표시합니다. 오류는 alert, 일반 안내는 status로 전달합니다. 중요한 안내는 duration을 0으로 지정합니다. |
| `/skeleton` | Skeleton의 label | 표시 문구를 함께 제공하고 장식 영역은 보조 기술에서 숨깁니다. |

```tsx
import { Stack } from '@inho-team/iknow-ui/layout';
import { Select } from '@inho-team/iknow-ui/select';
<Stack gap={12}><Select label="상태" name="status"><option>대기</option></Select></Stack>
```

UI 0.3.0 후보에서 app-shell, admin-shell, dashboard와 range를 독립적으로 가져올 수 있습니다. charts 서브패스를 사용할 때만 recharts@^3.11.3이 필요합니다.

UI 0.5.0 후보는 Select, Dialog, Tabs, Toast의 배치와 모양 옵션, Button의 모양·크기·로딩·링크 옵션, Badge, Banner와 빈 상태·오류 상태의 상자 모양을 추가합니다. 기존 호출의 모양은 바뀌지 않습니다. 옵션과 CSS 변수는 저장소의 docs/ui-kit.md에 있습니다.
