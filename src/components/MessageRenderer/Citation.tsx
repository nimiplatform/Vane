const Citation = ({
  href,
  children,
  onOpenFile,
  sourceIndex,
  label,
}: {
  href: string;
  children: React.ReactNode;
  onOpenFile: (url: string, sourceIndex?: number) => void;
  sourceIndex?: number;
  label?: string;
}) => {
  return (
    <a
      href={href}
      aria-label={label}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        if (href.startsWith('file_id://')) {
          event.preventDefault();
          onOpenFile(href, sourceIndex);
        }
      }}
      className="bg-light-secondary dark:bg-dark-secondary px-1 rounded ml-1 no-underline text-xs text-black/70 dark:text-white/70 relative"
    >
      {children}
    </a>
  );
};

export default Citation;
