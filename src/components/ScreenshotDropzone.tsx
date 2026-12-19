import React, { ClipboardEvent } from 'react';

interface ScreenshotDropzoneProps {
  onAttachImage: (file: Blob) => void;
  onPasteText?: (text: string) => void;
  subtitle?: string;
  compact?: boolean;
  children?: React.ReactNode;
}

const ScreenshotDropzone: React.FC<ScreenshotDropzoneProps> = ({
  onAttachImage,
  onPasteText,
  subtitle,
  compact = false,
  children,
}) => {
  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.includes('image')) {
        e.preventDefault();
        const blob = items[i].getAsFile();
        if (blob) {
          onAttachImage(blob);
          return;
        }
      }
    }

    if (onPasteText) {
      const text = e.clipboardData.getData('text');
      if (text && text.trim()) {
        e.preventDefault();
        onPasteText(text);
      }
    }
  };

  return (
    <div
      tabIndex={0}
      onPaste={handlePaste}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
          onAttachImage(file);
        }
      }}
      className={`border border-dashed border-black/45 dark:border-white/35 ${
        compact ? 'rounded-[14px] p-5 space-y-2' : 'rounded-[20px] p-6 flex flex-col items-center justify-center gap-2'
      } text-center text-black dark:text-white bg-[#f8fafc] dark:bg-[#0f172a]/70 hover:bg-[#fff9d9] dark:hover:bg-[#1e293b] transition-colors cursor-pointer outline-none`}
    >
      {children}
      {!compact && (
        <div className="w-8 h-8 rounded-full bg-white dark:bg-[#334155] border border-black dark:border-white/30 flex items-center justify-center text-xs font-bold text-black dark:text-white">
          📋
        </div>
      )}
      <p className="text-xs font-bold text-black dark:text-white uppercase tracking-[0.032em]">
        {subtitle ? (
          subtitle
        ) : (
          <>
            Press{' '}
            <kbd className="bg-white dark:bg-[#334155] text-black dark:text-white border border-black dark:border-white/30 rounded-full px-2 py-0.5 text-[10px] mx-1">
              Ctrl+V
            </kbd>{' '}
            {onPasteText ? 'to paste screenshot or code' : 'to paste screenshot'}
          </>
        )}
      </p>
      <label className="inline-block cursor-pointer text-[11px] font-bold underline uppercase tracking-[0.032em] text-black dark:text-white">
        {compact ? 'or browse image file' : 'or browse image'}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onAttachImage(file);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
};

export default ScreenshotDropzone;
