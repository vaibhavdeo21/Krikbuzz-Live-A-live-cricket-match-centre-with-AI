import type {
  AdminOverviewResponse,
  AdminSimulateInput,
  ApiErrorResponse,
  AskMatchResponse,
  AuthResponse,
  AuthUser,
  BallsResponse,
  ChatMessageRecord,
  CreatePredictionInput,
  InningsSummaryReport,
  LeaderboardEntry,
  LoginInput,
  MatchDetail,
  MatchSummary,
  PredictionRecord,
  SignupInput,
} from '@krikbuzz/shared';

const API_BASE = import.meta.env.VITE_API_URL || '';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, details?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('krikbuzz_token');
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errPayload = data as Partial<ApiErrorResponse>;
    throw new ApiClientError(
      response.status,
      errPayload.error?.code ?? 'REQUEST_FAILED',
      errPayload.error?.message ?? 'Request failed',
      errPayload.error?.details
    );
  }

  return data as T;
}

export const authApi = {
  signup: (input: SignupInput) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  login: (input: LoginInput) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),
  health: () =>
    request<{ status: string; service: string; timestamp: string; database: string }>(
      '/api/health'
    ),
};

export const matchApi = {
  list: () => request<{ matches: MatchSummary[] }>('/api/matches'),
  getById: (id: string) => request<{ match: MatchDetail }>(`/api/matches/${encodeURIComponent(id)}`),
  getBalls: (id: string, since = 0) =>
    request<BallsResponse>(`/api/matches/${encodeURIComponent(id)}/balls?since=${since}`),
};

export const socialApi = {
  getPredictions: (matchId: string) =>
    request<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`
    ),
  submitPrediction: (matchId: string, input: CreatePredictionInput) =>
    request<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    ),
  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),
  getChatMessages: (matchId: string) =>
    request<{ messages: ChatMessageRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`
    ),
  postChatMessage: (matchId: string, text: string) =>
    request<{ message: ChatMessageRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    ),
};

export const aiApi = {
  askMatch: (matchId: string, question: string) =>
    request<AskMatchResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  getSummary: (matchId: string) =>
    request<{ summaries: InningsSummaryReport[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summary`
    ),
};

export const adminApi = {
  getOverview: () => request<AdminOverviewResponse>('/api/admin/overview'),
  simulate: (matchId: string, action: AdminSimulateInput['action']) =>
    request<{ ok: boolean; matchId: string; action: string; simulator: { isRunning: boolean; isTicking: boolean } }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),
};
