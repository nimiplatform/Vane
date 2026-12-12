'use client';
import { ThemeProvider, useTheme } from 'next-themes';

import { useEffect } from 'react';

function DocumentAppearance() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (resolvedTheme === 'light' || resolvedTheme === 'dark') {
      document.documentElement.dataset.nimiScheme = resolvedTheme;
    }
  }, [resolvedTheme]);
  return null;
}

const ThemeProviderComponent = ({
  children,
  followSystem = false,
}: {
  children: React.ReactNode;
  followSystem?: boolean;
}) => {
  return (
    <ThemeProvider
      attribute="class"
      enableSystem={followSystem}
      defaultTheme={followSystem ? 'system' : 'dark'}
    >
      <DocumentAppearance />
      {children}
    </ThemeProvider>
  );
};

export default ThemeProviderComponent;
