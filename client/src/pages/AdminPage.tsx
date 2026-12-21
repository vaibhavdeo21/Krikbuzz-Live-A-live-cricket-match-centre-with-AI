import { Shield } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useAuthStore } from '@/store/auth.store';

export function AdminPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="space-y-6">
      <Card className="border-amber-500/30">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-amber-400" />
              <CardTitle>Admin Console</CardTitle>
            </div>
            <Badge variant="admin">ADMIN ONLY</Badge>
          </div>
          <CardDescription>
            Protected administrative workspace verified for {user?.email}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-300">
          Simulator controls, connected client telemetry, and AI service diagnostics will be wired
          here in Phase 5.
        </CardContent>
      </Card>
    </div>
  );
}
