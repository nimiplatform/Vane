'use client';
import { ThemeProvider, useTheme } from 'next-themes';
import { NimiThemeProvider } from '@nimiplatform/kit/ui';

function KitTheme({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  return (
    <NimiThemeProvider
      scheme={resolvedTheme === 'light' ? 'light' : 'dark'}
      accentPack="nimi-accent"
    >
      {children}
    </NimiThemeProvider>
  );
}

const ThemeProviderComponent = ({
  children, followSystem = false,
}: {
  children: React.ReactNode;
  followSystem?: boolean;
}) => {
  return (
    <ThemeProvider attribute="class" enableSystem={followSystem} defaultTheme={followSystem ? 'system' : 'dark'}>
      <KitTheme>{children}</KitTheme>
    </ThemeProvider>
  );
};

export default ThemeProviderComponent;
