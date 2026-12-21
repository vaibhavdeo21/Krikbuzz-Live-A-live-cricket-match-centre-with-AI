import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-sm font-semibold text-live-400">404</p>
      <h1 className="mt-2 text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The match centre route you requested does not exist.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to Match Centre</Button>
      </Link>
    </div>
  );
}
