import Analysis from "./Analysis"

export default function Reports({
  file, fileData, fileType, stage,
  analysisResult, analysisSaved, patientName,
  labs,
  onFileSelect, onUpload, onShowAnalysis,
  onBackToUpload, onAnalysisReady, onSave, onReset,
}) {

  if (stage === "analysis") return (
    <Analysis
      fileName={file?.name}
      patientName={patientName}
      existingResult={analysisResult}
      labs={labs}
      onBack={onBackToUpload}
      onSave={onSave}
      onNewReport={onReset}
      onAnalysisReady={onAnalysisReady}
    />
  )

  // Uploading + OCR in progress
  if (stage === "uploading") return (
    <div>
      <h1 className="text-4xl font-bold text-blue-900">Upload Medical Report</h1>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-16 mt-8 text-center">
        <div className="text-7xl mb-4 animate-bounce">🔬</div>
        <h2 className="text-2xl font-bold text-blue-900 mb-2">Processing Your Report…</h2>
        <p className="text-slate-400 text-sm mb-6">Running OCR to extract lab values — this may take up to 60 seconds</p>
        <div className="flex justify-center gap-3 flex-wrap">
          {["File uploaded", "Running EasyOCR", "Extracting lab values", "Building analysis"].map((s, i) => (
            <span key={i} className="bg-blue-50 text-blue-600 text-xs font-semibold px-4 py-2 rounded-full animate-pulse">{s}</span>
          ))}
        </div>
        <div className="mt-8 flex justify-center">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        </div>
        <p className="text-slate-300 text-xs mt-4">Checking every 5 seconds for results…</p>
      </div>
    </div>
  )

  return (
    <div>
      <h1 className="text-4xl font-bold text-blue-900">Upload Medical Report</h1>
      <p className="text-slate-400 mt-1 text-sm">Upload your report — our OCR pipeline extracts the real values for analysis</p>
      <div className="bg-white rounded-2xl shadow-sm border-2 border-dashed border-blue-300 mt-8 p-16 text-center">
        <div className="text-6xl mb-4">📄</div>
        <h2 className="text-2xl font-semibold text-blue-900">Choose PDF / Image</h2>
        <p className="text-slate-400 mt-1 text-sm">PDF · JPG · PNG</p>
        <label className="inline-block mt-6 bg-blue-700 hover:bg-blue-800 text-white px-6 py-3 rounded-xl cursor-pointer font-semibold text-sm transition-all">
          Choose File
          <input hidden type="file" accept=".png,.jpg,.jpeg,.pdf"
            onChange={e => {
              const f = e.target.files[0]
              if (!f) return
              const reader = new FileReader()
              reader.onload = ev => onFileSelect(f, ev.target.result, f.type)
              reader.readAsDataURL(f)
            }} />
        </label>
        {file && (
          <div className="mt-6">
            <div className="inline-flex items-center gap-3 bg-slate-50 border border-slate-100 rounded-xl px-4 py-3">
              <span className="text-xl">📎</span>
              <div className="text-left">
                <p className="font-semibold text-sm text-slate-700">{file.name}</p>
                <p className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB · Ready to upload</p>
              </div>
              <button onClick={onReset}
                className="ml-2 text-slate-300 hover:text-red-400 text-lg font-bold transition-all">✕</button>
            </div>
            <div className="mt-4">
              <button onClick={onUpload}
                className="bg-green-600 hover:bg-green-700 text-white px-8 py-3 rounded-xl font-semibold text-sm transition-all">
                ⬆ Upload &amp; Analyze
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-3">
              Your report will be scanned with EasyOCR — only real extracted values are shown
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
