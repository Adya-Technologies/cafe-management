import { ReactNode } from 'react';

/** Customer pages have light backgrounds, so they need the darker muted text. */
export default function CustomerPages({ children }: { children: ReactNode }) {
    return <div className="on-light">{children}</div>;
}
