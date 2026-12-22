import { showUploadError, useDocumentSelection } from '@/nimi/document-selection';
import { requireNimiRuntime } from '@nimiplatform/app-shell';
import { useLocation } from 'react-router-dom';
import { useVane } from '@/nimi/client-context';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverButton,
  PopoverPanel,
  Transition,
} from '@headlessui/react';
import {
  CopyPlus,
  File,
  Link,
  LoaderCircle,
  Paperclip,
  Plus,
  Trash,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useChat } from '@/lib/hooks/useChat';
import { AnimatePresence } from 'motion/react';
import { motion } from 'motion/react';

const Attach = () => {
  const vane = useVane();
  const {
    files,
    setFiles,
    setFileIds,
    fileIds,
    setUploadingFiles,
    uploadingFiles,
    sources,
    optimizationMode,
  } = useChat();

  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<any>(null);
  const activeClientRef = useRef(vane);
  const mountedRef = useRef(true);
  activeClientRef.current = vane;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const picker = useDocumentSelection();
  const location = useLocation();
  const choose = () => {
    if (vane.kind === 'guest') {
      void requireNimiRuntime({
        feature: 'Upload private documents',
        action: 'ai',
        slotId: 'embed',
      });
      return;
    }
    if (picker) {
      picker.choose({
        route: location.pathname,
        scope: vane.scopeKey!,
        workspace: vane.workspaceKey!,
        attached: files,
        sources,
        mode: optimizationMode,
      });
      return;
    }
    fileInputRef.current?.click();
  };

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;

    if (!selectedFiles?.length) {
      return;
    }

    const requestClient = vane;
    setLoading(true);
    setUploadingFiles(true);

    try {
      const resData = { files: await requestClient.upload(Array.from(selectedFiles)) };
      if (!mountedRef.current || activeClientRef.current !== requestClient) return;

      setFiles([...files, ...resData.files]);
      setFileIds([
        ...fileIds,
        ...resData.files.map((file: any) => file.fileId),
      ]);
    } catch (error) {
      if (mountedRef.current && activeClientRef.current === requestClient) {
        showUploadError(error);
      }
    } finally {
      if (mountedRef.current && activeClientRef.current === requestClient) {
        setLoading(false);
        setUploadingFiles(false);
      }
      e.target.value = '';
    }
  };

  return loading ? (
    <div className="active:border-none hover:bg-light-200 hover:dark:bg-dark-200 p-2 rounded-lg focus:outline-none text-black/50 dark:text-white/50 transition duration-200">
      <LoaderCircle size={16} className="text-sky-500 animate-spin" />
    </div>
  ) : files.length > 0 ? (
    <Popover className="relative w-full max-w-[15rem] md:max-w-md lg:max-w-lg">
      {({ open }) => (
        <>
          <PopoverButton
            type="button"
            aria-label="Attached files"
            className="active:border-none hover:bg-light-200 hover:dark:bg-dark-200 p-2 rounded-lg focus:outline-none headless-open:text-black dark:headless-open:text-white text-black/50 dark:text-white/50 active:scale-95 transition duration-200 hover:text-black dark:hover:text-white"
          >
            <File size={16} className="text-sky-500" />
          </PopoverButton>
          <AnimatePresence>
            {open && (
              <PopoverPanel
                className="absolute z-10 w-64 md:w-[350px] right-0"
                static
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.1, ease: 'easeOut' }}
                  className="origin-top-right bg-light-primary dark:bg-dark-primary border rounded-md border-light-200 dark:border-dark-200 w-full max-h-[200px] md:max-h-none overflow-y-auto flex flex-col"
                >
                  <div className="flex flex-row items-center justify-between px-3 py-2">
                    <h4 className="text-black/70 dark:text-white/70 text-sm">
                      Attached files
                    </h4>
                    <div className="flex flex-row items-center space-x-4">
                      <button
                        type="button"
                        disabled={!!picker && uploadingFiles}
                        onClick={choose}
                        className="flex flex-row items-center space-x-1 text-black/70 dark:text-white/70 hover:text-black hover:dark:text-white transition duration-200 focus:outline-none"
                      >
                        {!picker && (
                          <input
                            type="file"
                            onChange={handleChange}
                            ref={fileInputRef}
                            accept=".pdf,.docx,.txt"
                            multiple
                            hidden
                          />
                        )}
                        <Plus size={16} />
                        <p className="text-xs">Add</p>
                      </button>
                      <button
                        type="button"
                        disabled={!!picker && uploadingFiles}
                        onClick={() => {
                          setFiles([]);
                          setFileIds([]);
                        }}
                        className="flex flex-row items-center space-x-1 text-black/70 dark:text-white/70 hover:text-black hover:dark:text-white transition duration-200 focus:outline-none"
                      >
                        <Trash size={13} />
                        <p className="text-xs">Clear</p>
                      </button>
                    </div>
                  </div>
                  <div className="h-[0.5px] mx-2 bg-white/10" />
                  <div className="flex flex-col items-center">
                    {files.map((file, i) => (
                      <div
                        key={i}
                        className="flex flex-row items-center justify-start w-full space-x-3 p-3"
                      >
                        <div className="bg-light-100 dark:bg-dark-100 flex items-center justify-center w-9 h-9 rounded-md">
                          <File
                            size={16}
                            className="text-black/70 dark:text-white/70"
                          />
                        </div>
                        <p className="text-black/70 dark:text-white/70 text-xs">
                          {file.fileName.length > 25
                            ? file.fileName
                                .replace(/\.\w+$/, '')
                                .substring(0, 25) +
                              '...' +
                              file.fileExtension
                            : file.fileName}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </PopoverPanel>
            )}
          </AnimatePresence>
        </>
      )}
    </Popover>
  ) : (
    <button
      type="button"
      aria-label="Attach files"
      disabled={!!picker && uploadingFiles}
      onClick={choose}
      className={cn(
        'flex items-center justify-center active:border-none hover:bg-light-200 hover:dark:bg-dark-200 p-2 rounded-lg focus:outline-none headless-open:text-black dark:headless-open:text-white text-black/50 dark:text-white/50 active:scale-95 transition duration-200 hover:text-black dark:hover:text-white',
      )}
    >
      {!picker && (
        <input
          type="file"
          onChange={handleChange}
          ref={fileInputRef}
          accept=".pdf,.docx,.txt"
          multiple
          hidden
        />
      )}
      <Paperclip size={16} />
    </button>
  );
};

export default Attach;
