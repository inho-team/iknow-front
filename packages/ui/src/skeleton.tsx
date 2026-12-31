export function Skeleton({ label = '불러오는 중' }: { label?: string }) {
  return (
    <div role="status">
      {label}
      <div aria-busy="true">
        <div className="iknow-skeleton" aria-hidden="true" />
      </div>
    </div>
  );
}
