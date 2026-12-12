import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gradient-to-b from-[#EFF8FF] via-[#FFFDF7] to-[#FEF9EC] text-[#182945] atelier-paper-dots flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFFDF4] border-2 border-[#BFDBFE] rounded-3xl p-6 text-center shadow-sm">
            <h1 className="font-display text-lg font-extrabold text-[#0F2744]">
              Có sự cố khi tải dữ liệu
            </h1>
            <p className="mt-2 text-sm text-[#5A6577] leading-relaxed">
              Vui lòng tải lại trang để tiếp tục học. Nếu lỗi vẫn lặp lại, hãy đăng xuất rồi đăng nhập lại.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-105 rounded-xl shadow-xs transition-all"
            >
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
