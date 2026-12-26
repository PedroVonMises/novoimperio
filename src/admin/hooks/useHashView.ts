import { useCallback, useEffect, useState } from 'react';
import { ADMIN_VIEWS, type AdminView } from '../components/AdminNav';

function viewFrom(id: string): AdminView | undefined {
  return ADMIN_VIEWS.find((view) => view.id === id)?.id;
}

/** Tela atual do painel, guardada no endereço (`/admin/#retirada`). Desconhecido abre Pedidos. */
export function useHashView(): [AdminView, (view: AdminView) => void] {
  const [view, setView] = useState<AdminView>(() => viewFrom(window.location.hash.slice(1)) ?? 'pedidos');

  useEffect(() => {
    const syncFromAddress = (event: HashChangeEvent): void => {
      // `newURL`, e não o endereço atual: duas trocas seguidas geram dois avisos.
      const id = new URL(event.newURL).hash.slice(1);
      const next = viewFrom(id);
      // "Pular para o conteúdo" também muda o endereço, mas não troca de tela.
      if (!next && document.getElementById(id)) return;
      setView(next ?? 'pedidos');
    };
    window.addEventListener('hashchange', syncFromAddress);
    return () => window.removeEventListener('hashchange', syncFromAddress);
  }, []);

  const openView = useCallback((next: AdminView): void => {
    setView(next);
    window.location.hash = next;
  }, []);

  return [view, openView];
}
