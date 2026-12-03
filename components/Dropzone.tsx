import React, { useState, useRef } from 'react';
import { Upload, FileUp, AlertCircle, FileType } from 'lucide-react';

interface DropzoneProps {
  onFileAccepted: (file: File) => void;
  error: string | null;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onFileAccepted, error }) => {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndProcess(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      validateAndProcess(e.target.files[0]);
    }
  };

  const validateAndProcess = (file: File) => {
    if (file.type === "text/csv" || file.name.endsWith(".csv")) {
      onFileAccepted(file);
    } else {
      alert("Please upload a valid CSV file.");
    }
  };

  const onButtonClick = () => {
    inputRef.current?.click();
  };

  return (
    <div 
      className={`
        relative w-full rounded-xl border-[3px] border-dashed transition-all duration-200 ease-in-out
        flex flex-col items-center justify-center text-center p-12 min-h-[320px] cursor-pointer
        ${isDragActive 
          ? 'border-[#008060] bg-[#008060]/5 scale-[0.99]' 
          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
        }
        ${error ? 'border-red-400 bg-red-50 hover:bg-red-50' : ''}
      `}
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      onClick={onButtonClick}
    >
      <input 
        ref={inputRef}
        type="file" 
        className="hidden" 
        accept=".csv"
        onChange={handleChange}
      />

      <div className={`
        w-20 h-20 rounded-2xl flex items-center justify-center mb-6 transition-colors duration-200
        ${isDragActive ? 'bg-[#008060] text-white' : 'bg-slate-100 text-slate-400'}
        ${error ? 'bg-red-100 text-red-500' : ''}
      `}>
        {error ? <AlertCircle size={40} /> : <FileUp size={40} />}
      </div>

      {error ? (
        <div className="max-w-md">
          <h3 className="text-xl font-semibold text-red-600 mb-2">Parsing Error</h3>
          <p className="text-red-500">{error}</p>
        </div>
      ) : (
        <>
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            Drag & Drop your CSV file here
          </h3>
          <p className="text-slate-500 mb-8 max-w-sm">
            Or click to browse your files. We support standard CSV formats with headers.
          </p>
          <button 
            type="button" // Explicitly type button to prevent form submission if wrapped in form
            className="px-6 py-3 bg-white border border-slate-200 rounded-lg shadow-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-all hover:shadow-md"
          >
            Select File
          </button>
        </>
      )}
    </div>
  );
};