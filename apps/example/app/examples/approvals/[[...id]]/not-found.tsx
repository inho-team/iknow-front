import Link from 'next/link';
export default function Missing() {
  return (
    <main>
      <h1>페이지를 찾을 수 없습니다</h1>
      <Link href="/">첫 화면</Link>
    </main>
  );
}
