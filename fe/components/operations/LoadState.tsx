import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';

export default function LoadState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
    if (!failed) return <div className="flex h-64 items-center justify-center"><Spinner size="lg" /></div>;
    return (
        <div className="panel p-10 text-center">
            <p className="mb-4 text-sm">This could not be loaded.</p>
            <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>
        </div>
    );
}
