import '@inho-team/iknow-ui/styles.css';
import '@inho-team/iknow-ui/base.css';
import './globals.css';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'iKnow 서비스 상태' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body data-iknow-base="">
        {children}
        <footer>
          <Link prefetch={false} href="/terms">
            이용약관
          </Link>
          <Link prefetch={false} href="/privacy">
            개인정보 처리방침
          </Link>
        </footer>
      </body>
    </html>
  );
}
