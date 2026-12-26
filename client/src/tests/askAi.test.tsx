import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AskMatchPanel } from '@/components/ai/AskMatchPanel';
import { aiApi } from '@/lib/api';

describe('Phase 5 Client Ask Match AI Panel', () => {
  it('submits a question and renders the grounded answer', async () => {
    const spy = vi.spyOn(aiApi, 'askMatch').mockResolvedValue({
      answer: 'R. Sharma (MM) is the top scorer with 42 runs off 25 balls.',
      grounded: true,
      provider: 'deterministic',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={queryClient}>
        <AskMatchPanel matchId="demo" />
      </QueryClientProvider>
    );

    await user.click(screen.getByRole('button', { name: /who is the top scorer\?/i }));

    expect(spy).toHaveBeenCalledWith('demo', 'Who is the top scorer?');
    expect(
      await screen.findByText(/R\. Sharma \(MM\) is the top scorer with 42 runs/i)
    ).toBeInTheDocument();
  });
});
