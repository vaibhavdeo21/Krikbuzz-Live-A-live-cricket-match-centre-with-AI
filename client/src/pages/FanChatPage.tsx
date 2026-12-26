import { useCallback, useState } from 'react';
import type { ChatMessageRecord } from '@krikbuzz/shared';
import { FanChatPanel } from '@/components/social/FanChatPanel';
import { useMatchSocket } from '@/hooks/useMatchSocket';

export function FanChatPage() {
  const [liveMessages, setLiveMessages] = useState<ChatMessageRecord[]>([]);

  const handleChatMessage = useCallback((msg: ChatMessageRecord) => {
    setLiveMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-100);
    });
  }, []);

  useMatchSocket({
    matchId: 'demo',
    onBall: () => undefined,
    onChatMessage: handleChatMessage,
  });

  return (
    <div className="mx-auto max-w-3xl">
      <FanChatPanel
        matchId="demo"
        liveMessages={liveMessages}
        onMessageSent={handleChatMessage}
      />
    </div>
  );
}
