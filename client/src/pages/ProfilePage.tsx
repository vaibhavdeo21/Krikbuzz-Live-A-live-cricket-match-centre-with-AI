import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useAuthStore } from '@/store/auth.store';

export function ProfilePage() {
  const { user, logout } = useAuthStore();

  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>{user.name}</CardTitle>
              <CardDescription>{user.email}</CardDescription>
            </div>
            <Badge variant={user.role === 'admin' ? 'admin' : 'live'}>
              {user.role.toUpperCase()}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-slate-800 bg-navy-950/60 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">User ID</p>
              <p className="font-mono text-xs text-slate-200">{user.id}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Role</p>
              <p className="capitalize text-slate-200">{user.role}</p>
            </div>
          </div>

          <Button variant="outline" onClick={logout}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
