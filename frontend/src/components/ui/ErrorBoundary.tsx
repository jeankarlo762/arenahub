import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * Sem isto, um erro ao desenhar qualquer tela deixava a página inteira em branco. Mostra um aviso com
 * botão de recarregar e registra o erro no console (ponto de ligação para um serviço de erros).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="min-h-screen flex items-center justify-center p-6 bg-background">
        <div className="max-w-md w-full rounded-xl border border-border bg-surface p-6 text-center">
          <h1 className="text-lg font-semibold text-fg">Algo deu errado nesta tela</h1>
          <p className="mt-2 text-sm text-fg-muted">
            Recarregue a página para tentar de novo. Se continuar, fale com o suporte.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex items-center justify-center rounded-lg px-4 h-[38px] text-sm font-semibold bg-primary-500 text-white hover:bg-primary-600"
          >
            Recarregar
          </button>
        </div>
      </div>
    )
  }
}
