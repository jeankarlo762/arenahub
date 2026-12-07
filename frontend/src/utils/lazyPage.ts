import { lazy, type ComponentType } from 'react'

const RELOAD_KEY = 'arenahub:chunk-reload'

/**
 * `React.lazy` com uma proteção para deploys: depois de uma versão nova, os arquivos da versão antiga
 * somem do servidor e quem estava com o app aberto recebe erro ao abrir outra tela. Nesse caso
 * recarrega a página uma vez (pega a versão nova); se falhar de novo, deixa o erro seguir para o
 * ErrorBoundary.
 */
export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load()
      sessionStorage.removeItem(RELOAD_KEY)
      return mod
    } catch (err) {
      if (!sessionStorage.getItem(RELOAD_KEY)) {
        sessionStorage.setItem(RELOAD_KEY, '1')
        window.location.reload()
        return new Promise<never>(() => { /* a página vai recarregar */ })
      }
      throw err
    }
  })
}
