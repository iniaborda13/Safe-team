import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocurrió un error inesperado.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Algo salió mal al mostrar la pantalla.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'No tenés permisos suficientes para ver o editar estos datos.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'Se alcanzó el límite diario gratuito de uso de la base de datos.';
      }
      return (
        <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#223554] bg-[#0F192B] p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold">Ocurrió un problema</h1>
            <p className="mt-2 text-sm text-[#9FB4D0]">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-5 py-2.5 text-sm font-semibold text-[#07111F] hover:bg-white transition"
            >
              <RotateCcw className="h-4 w-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
