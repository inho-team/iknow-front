'use client';
import { type ReactNode } from 'react';
import { Button, EmptyState, ErrorState } from './index.js';
import { Skeleton } from './skeleton.js';
export type Column<T> = {
  id: string;
  label: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  numeric?: boolean;
};
type Sort = { column: string; direction: 'ascending' | 'descending' };
export type TableProps<T> = {
  caption: string;
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string;
  filters?: ReactNode;
  actions?: (row: T) => ReactNode;
  sort?: Sort;
  onSort?: (sort: Sort) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  nextCursor?: string;
  onMore?: (cursor: string) => void;
};
function Header<T>({ column, sort, onSort }: { column: Column<T>; sort?: Sort; onSort?: TableProps<T>['onSort'] }) {
  const direction = sort?.column === column.id ? sort.direction : undefined;
  if (!column.sortable || !onSort) return <th scope="col">{column.label}</th>;
  return (
    <th scope="col" aria-sort={direction ?? 'none'}>
      <Button
        onClick={() => onSort({ column: column.id, direction: direction === 'ascending' ? 'descending' : 'ascending' })}
      >
        {column.label} {direction === 'ascending' ? '↑' : direction === 'descending' ? '↓' : '↕'}
      </Button>
    </th>
  );
}
function Body<T>({ rows, columns, caption, actions, rowKey, sort, onSort }: TableProps<T>) {
  return (
    <div className="iknow-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <Header key={column.id} column={column} sort={sort} onSort={onSort} />
            ))}
            {actions && <th scope="col">작업</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.id} className={column.numeric ? 'iknow-numeric' : undefined}>
                  {column.cell(row)}
                </td>
              ))}
              {actions && <td>{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function DataTable<T>(props: TableProps<T>) {
  const { rows, filters, error, loading, onRetry, nextCursor, onMore } = props;
  return (
    <div className="iknow-stack">
      {filters}
      {error && <ErrorState retry={onRetry}>{error}</ErrorState>}
      {rows.length > 0 ? (
        <Body {...props} />
      ) : (
        !loading && !error && <EmptyState title="결과가 없습니다." description="검색 조건을 확인해 주세요." />
      )}
      {loading && <Skeleton />}
      {nextCursor && onMore && (
        <Button disabled={loading} onClick={() => onMore(nextCursor)}>
          더 보기
        </Button>
      )}
    </div>
  );
}
