'use client';
import { ThemeProvider } from 'next-themes';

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
      {children}
    </ThemeProvider>
  );
};

export default ThemeProviderComponent;
