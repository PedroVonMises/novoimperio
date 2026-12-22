import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiError, fetchAdminOrders } from '../api';
import type { AdminOrdersResponseDto } from '../types';

const AUTO_REFRESH_MS = 60_000;

export interface AdminReportState {
  data: AdminOrdersResponseDto | null;
  /** false enquanto `data` ainda é do período anterior. */
  matchesPeriod: boolean;
  loading: boolean;
  refreshing: boolean;
  errorMessage: string | null;
  refresh: () => Promise<void>;
}

/** Relatório do período, atualizado a cada minuto enquanto a aba está visível. */
export function useAdminReport(
  period: { from: string; to: string },
  onUnauthorized: (message?: string) => void,
): AdminReportState {
  const { from, to } = period;
  const [data, setData] = useState<AdminOrdersResponseDto | null>(null);
  const [loadedPeriod, setLoadedPeriod] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const loadOrders = useCallback(
    async (mode: 'initial' | 'refresh' | 'auto' = 'refresh'): Promise<void> => {
      // A atualização automática nunca interrompe uma consulta pedida pela pessoa.
      if (mode === 'auto' && requestRef.current) return;
      requestRef.current?.abort();
      const request = new AbortController();
      requestRef.current = request;

      if (mode === 'initial') setLoading(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode !== 'auto') setErrorMessage(null);

      try {
        const response = await fetchAdminOrders(
          { from: from || undefined, to: to || undefined },
          request.signal,
        );
        if (requestRef.current !== request) return;
        setData(response);
        setLoadedPeriod(`${from}|${to}`);
        setErrorMessage(null);
      } catch (err) {
        // Resposta de um período que já não está na tela.
        if (requestRef.current !== request) return;
        if (err instanceof AdminApiError && err.status === 401) {
          setData(null);
          onUnauthorized('Sua sessão expirou. Informe a chave administrativa novamente.');
          return;
        }
        if (err instanceof AdminApiError && err.status === 429) {
          const wait = err.retryAfterSeconds ? ` Aguarde ${err.retryAfterSeconds}s.` : '';
          setErrorMessage(`Limite temporário de consultas atingido.${wait}`);
        } else if (err instanceof AdminApiError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('Falha ao carregar pedidos de fantasias. Tente atualizar.');
        }
      } finally {
        if (requestRef.current === request) {
          requestRef.current = null;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [from, to, onUnauthorized],
  );

  useEffect(() => {
    void loadOrders(data === null ? 'initial' : 'refresh');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  useEffect(
    () => () => {
      const request = requestRef.current;
      requestRef.current = null;
      request?.abort();
    },
    [],
  );

  useEffect(() => {
    let lastRefresh = Date.now();
    const refreshIfDue = (): void => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefresh < AUTO_REFRESH_MS) return;
      lastRefresh = Date.now();
      void loadOrders('auto');
    };
    const timer = window.setInterval(refreshIfDue, AUTO_REFRESH_MS);
    document.addEventListener('visibilitychange', refreshIfDue);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfDue);
    };
  }, [loadOrders]);

  const refresh = useCallback(() => loadOrders('refresh'), [loadOrders]);

  return {
    data,
    matchesPeriod: loadedPeriod === `${from}|${to}`,
    loading,
    refreshing,
    errorMessage,
    refresh,
  };
}
