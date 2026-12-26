import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Send, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { aiApi, ApiClientError } from '@/lib/api';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who is currently batting?',
  'What is the current run rate?',
  'How many boundaries have been hit?',
  'What is the current partnership?',
  'Who took the most wickets?',
];

interface QAItem {
  question: string;
  answer: string;
  provider: 'gemini' | 'deterministic';
}

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QAItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const askMutation = useMutation({
    mutationFn: (q: string) => aiApi.askMatch(matchId, q),
    onSuccess: (res, askedQuestion) => {
      setHistory((prev) => [
        { question: askedQuestion, answer: res.answer, provider: res.provider },
        ...prev,
      ]);
      setQuestion('');
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to query Match AI right now.'
      );
    },
  });

  function submitQuestion(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    setErrorMsg(null);
    askMutation.mutate(trimmed);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-live-400" />
              Ask the Match AI
            </CardTitle>
            <CardDescription>
              Strictly grounded in persisted match statistics — zero fabricated numbers
            </CardDescription>
          </div>
          <Badge variant="live">Grounded</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={askMutation.isPending}
              onClick={() => submitQuestion(q)}
              className="rounded-full border border-slate-700/80 bg-navy-950/70 px-3 py-1 text-xs text-slate-300 hover:border-pitch-500 hover:text-white disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, batters, bowlers, boundaries, or overs..."
            maxLength={300}
            disabled={askMutation.isPending}
          />
          <Button type="submit" disabled={question.trim().length < 2 || askMutation.isPending}>
            <Send className="h-4 w-4" />
            <span>{askMutation.isPending ? 'Asking...' : 'Ask'}</span>
          </Button>
        </form>

        {errorMsg && (
          <p role="alert" className="text-xs text-rose-400">
            {errorMsg}
          </p>
        )}

        <div className="space-y-3">
          {history.map((item, idx) => (
            <div
              key={`${item.question}-${idx}`}
              className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-live-400">Q: {item.question}</p>
                <span className="font-mono text-[10px] uppercase text-slate-500">
                  {item.provider}
                </span>
              </div>
              <p className="text-sm text-slate-100">{item.answer}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
