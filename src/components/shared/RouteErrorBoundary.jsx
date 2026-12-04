import React from 'react';
import { ErrorState } from './StatePatterns';
import { normalizeUserError } from '../../services/dataAccess';

export default class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorInfo: normalizeUserError(error) };
  }

  componentDidCatch(error, info) {
    if (typeof this.props.onReportError === 'function') {
      this.props.onReportError(this.props.routeId, error, info);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorInfo: null });
    if (typeof this.props.onResetRoute === 'function') {
      this.props.onResetRoute();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          testId="route-error-fallback"
          title={`Error loading "${this.props.routeLabel || this.props.routeId}"`}
          message={
            this.state.errorInfo?.message ||
            'This route encountered an unexpected error. Other routes and your saved data remain safe.'
          }
          onRetry={this.handleRetry}
          secondaryLabel="Return to Today"
          onSecondary={this.props.onGoHome}
        />
      );
    }

    return this.props.children;
  }
}
