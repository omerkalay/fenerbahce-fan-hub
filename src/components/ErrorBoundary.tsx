import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
    children: ReactNode;
    fallbackTitle?: string;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('[ErrorBoundary]', error, info.componentStack);
    }

    private handleReset = () => {
        this.setState({ hasError: false });
    };

    render() {
        if (this.state.hasError) {
            const title = this.props.fallbackTitle ?? 'Bu bölüm';

            return (
                <div className="space-y-3 px-4 py-8 text-center">
                    <p className="text-sm text-slate-300">
                        {title} yüklenirken bir hata oluştu.
                    </p>
                    <button
                        onClick={this.handleReset}
                        className="min-h-11 rounded-2xl bg-yellow-400 px-5 text-sm font-bold text-black transition-colors hover:bg-yellow-300"
                    >
                        Tekrar Dene
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
