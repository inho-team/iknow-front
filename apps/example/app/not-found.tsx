import Link from 'next/link';

export const metadata = { title: '페이지를 찾을 수 없습니다 | iKnow' };

export default function NotFound() {
  return (
    <main className="status-page">
      <h1>페이지를 찾을 수 없습니다</h1>
      <p className="status-page__description">주소가 바뀌었거나 삭제된 페이지입니다.</p>
      <Link href="/">서비스 상태로 이동</Link>
    </main>
  );
}
