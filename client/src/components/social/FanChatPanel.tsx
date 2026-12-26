import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ChatMessageRecord } from '@krikbuzz/shared';
import { AlertCircle, MessageSquare, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ApiClientError, socialApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function FanChatPanel({
  matchId,
  liveMessages,
  onMessageSent,
}: {
  matchId: string;
  liveMessages: ChatMessageRecord[];
  onMessageSent?: (msg: ChatMessageRecord) => void;
}) {
  const user = useAuthStore((s) => s.user);
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const chatQuery = useQuery({
    queryKey: ['chat', matchId],
    queryFn: () => socialApi.getChatMessages(matchId),
  });

  const postMutation = useMutation({
    mutationFn: (messageText: string) => socialApi.postChatMessage(matchId, messageText),
    onSuccess: (res) => {
      setText('');
      setErrorMsg(null);
      onMessageSent?.(res.message);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.status === 422) {
          setErrorMsg(`Moderation: ${err.message}`);
        } else if (err.status === 429) {
          setErrorMsg(`Slow down: ${err.message}`);
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg('Failed to send message.');
      }
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    postMutation.mutate(trimmed);
  }

  // Merge REST history and live WebSocket messages without duplicates
  const mergedMap = new Map<string, ChatMessageRecord>();
  for (const m of chatQuery.data?.messages ?? []) mergedMap.set(m.id, m);
  for (const m of liveMessages) mergedMap.set(m.id, m);
  const messages = Array.from(mergedMap.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="h-4 w-4 text-live-400" />
          Live Fan Chat
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="max-h-80 space-y-2.5 overflow-y-auto rounded-xl border border-slate-800/80 bg-navy-950/60 p-3.5">
          {chatQuery.isLoading && messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Loading fan chat...</p>
          ) : messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No messages yet. Start the match conversation!
            </p>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="rounded-lg bg-navy-900/90 px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{msg.userName}</span>
                    {msg.userRole === 'admin' && (
                      <Badge variant="admin" className="text-[10px]">
                        ADMIN
                      </Badge>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-slate-200 break-words">{msg.text}</p>
              </div>
            ))
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {user ? (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Cheer for your team (max 5 msgs / 10s)..."
              disabled={postMutation.isPending}
            />
            <Button type="submit" disabled={!text.trim() || postMutation.isPending}>
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-navy-950/60 px-4 py-3 text-xs text-slate-300">
            <span>Sign in to join the moderated live fan chat.</span>
            <Link to="/login">
              <Button size="sm">Sign in</Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
