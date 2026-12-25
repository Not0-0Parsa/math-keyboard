import { useEffect, useRef, useState, useCallback } from "react";

declare global {
  interface Window {
    MathQuill: any;
    jQuery: any;
  }
}

interface ButtonDef {
  label: string;
  latex: string;
  wrap?: string;         // Template for wrapping selected text (# = selection)
  cursorLeft?: number;   // Left keystrokes after write (no-selection case)
  wrapCursorLeft?: number; // Left keystrokes after wrapping (selection case)
  customRender?: boolean;
}

interface CategoryDef {
  title: string;
  icon: string;
  buttons: ButtonDef[];
}

// Small square placeholder icon
function SmallBox() {
  return (
    <span
      className="inline-block border-2 border-current rounded-[2px] opacity-80"
      
      style={{ width: 7, height: 7 }}
    />
  );
}

// Bigger square placeholder icon
function BigBox() {
  return (
    <span
      className="inline-block border-2 border-current rounded-[2px]"
      style={{ width: 13, height: 13 }}
    />
  );
}
function MediumBox() {
  return (
    <span
      className="inline-block border-2 border-current rounded-[2px]"
      style={{ width: 11, height: 11 }}
    />
  );
}

// Helper to get selected LaTeX from MathQuill field
function getSelectedLatex(mf: any): string {
  try {
    const cursor = mf.__controller.cursor;
    if (cursor && cursor.selection) {
      return cursor.selection.join("latex");
    }
  } catch (_e) {
    // Internal API not available, ignore
  }
  return "";
}

function getOutputLatex(mf: any): string {
  return mf.latex().replace(/\\text\{∫\}/g, "\\int ");
}

function normalizeMathQuillLatex(value: string): string {
  const trimmed = value.trim();
  const displayMath = /^\\\[([\s\S]*?)\\\]$/.exec(trimmed);
  const mathOnly = displayMath ? displayMath[1].trim() : trimmed;

  return mathOnly
    .replace(/\\[,;!:]/g, " ")
    .replace(/(\\(?:sin|cos|tan|cot|sec|csc|ln|log))\^([A-Za-z0-9])/g, "$1^{$2}")
    .replace(/\\int(?![A-Za-z_^])/g, "\\text{∫}");
}

function validateLatex(value: string): string | null {
  if (!value.trim()) return null;

  if (/\\boxed(?![A-Za-z])/i.test(value)) {
    return "There is \\boxed in this LaTeX. It cannot be rendered by the editor; delete \\boxed and try again.";
  }

  let braceDepth = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "\\") {
      if (i === value.length - 1) return "LaTeX cannot end with a backslash.";
      i++;
      continue;
    }
    if (value[i] === "{") braceDepth++;
    if (value[i] === "}") {
      braceDepth--;
      if (braceDepth < 0) return "There is an unmatched closing brace (}).";
    }
  }
  if (braceDepth !== 0) return "There is an unmatched opening brace ({).";

  const displayOpenCount = (value.match(/\\\[/g) || []).length;
  const displayCloseCount = (value.match(/\\\]/g) || []).length;
  if (displayOpenCount !== displayCloseCount) {
    return "Every display-math opener (\\[) needs a matching closer (\\]).";
  }

  const leftCount = (value.match(/\\left(?![A-Za-z])/g) || []).length;
  const rightCount = (value.match(/\\right(?![A-Za-z])/g) || []).length;
  if (leftCount !== rightCount) return "Every \\left delimiter needs a matching \\right delimiter.";

  if (/\\(?:frac|sqrt|text|mathrm|mathbf|operatorname)(?![A-Za-z])\s*$/.test(value)) {
    return "This command is missing its argument.";
  }

  return null;
}

const categories: CategoryDef[] = [
  {
    title: "Calculus & Limits",
    icon: "∫",
    buttons: [
      { label: "d/dx", latex: "\\frac{d}{dx}", wrap: "\\frac{d}{dx}#" },
      { label: "lim→n", latex: "\\lim_{x\\to}", wrap: "\\lim_{x\\to}#",cursorLeft: 1, customRender: true },
      { label: "lim→+∞", latex: "\\lim_{x\\to+\\infty}", wrap: "\\lim_{x\\to\\infty}#" },
      { label: "lim→-∞", latex: "\\lim_{x\\to-\\infty}", wrap: "\\lim_{x\\to-\\infty}#" },
      { label: "lim→0", latex: "\\lim_{x\\to0}", wrap: "\\lim_{x\\to0}#" },
      { label: "lim→0⁺", latex: "\\lim_{x\\to0^{+}}", wrap: "\\lim_{x\\to0^{+}}#" },
      { label: "lim→0⁻", latex: "\\lim_{x\\to0^{-}}", wrap: "\\lim_{x\\to0^{-}}#" },
      { label: "∫", latex: "\\int_{}^{}", wrap: "\\int_{}^{} #", customRender: true },
      { label: "∫ dx", latex: "\\text{∫}dx", cursorLeft: 2, customRender: true },
      { label: "∑", latex: "\\sum_{n=0}^{\\infty}", wrap: "\\sum_{n=0}^{\\infty}#" },
    ],
  },
  {
    title: "Algebra & Roots",
    icon: "√",
    buttons: [
      { label: "x²", latex: "^{2}", wrap: "\\left(#\\right)^{2}", customRender: true },
      { label: "x³", latex: "^{3}", wrap: "\\left(#\\right)^{3}", customRender: true },
      { label: "xⁿ", latex: "^{}", wrap: "\\left(#\\right)^{}", cursorLeft: 1, customRender: true },
      { label: "√", latex: "\\sqrt{}", wrap: "\\sqrt{#}", cursorLeft: 1, customRender: true },
      { label: "³√", latex: "\\sqrt[3]{}", wrap: "\\sqrt[3]{#}", cursorLeft: 1, customRender: true },
      { label: "ⁿ√", latex: "\\sqrt[]{}", wrap: "\\sqrt[]{#}", cursorLeft: 2, customRender: true },
      { label: "a/b", latex: "\\frac{}{}", wrap: "\\frac{#}{}", cursorLeft: 2, wrapCursorLeft: 1, customRender: true },
      { label: "±", latex: "\\pm" },
      { label: "×", latex: "\\times" },
      { label: "÷", latex: "\\div" },
      { label: "|x|", latex: "\\left|\\right|", wrap: "\\left|#\\right|", cursorLeft: 1 ,customRender: true},
      { label: "n!", latex: "!", cursorLeft: 1 ,customRender: true},
    ],
  },
  {
    title: "Trig & Logarithms",
    icon: "θ",
    buttons: [
      { label: "sin", latex: "\\sin\\left(\\right)", wrap: "\\sin\\left(#\\right)", cursorLeft: 1 },
      { label: "cos", latex: "\\cos\\left(\\right)", wrap: "\\cos\\left(#\\right)", cursorLeft: 1 },
      { label: "tan", latex: "\\tan\\left(\\right)", wrap: "\\tan\\left(#\\right)", cursorLeft: 1 },
      { label: "sin⁻¹", latex: "\\sin^{-1}\\left(\\right)", wrap: "\\sin^{-1}\\left(#\\right)", cursorLeft: 1 },
      { label: "cos⁻¹", latex: "\\cos^{-1}\\left(\\right)", wrap: "\\cos^{-1}\\left(#\\right)", cursorLeft: 1 },
      { label: "tan⁻¹", latex: "\\tan^{-1}\\left(\\right)", wrap: "\\tan^{-1}\\left(#\\right)", cursorLeft: 1 },
      { label: "ln", latex: "\\ln\\left(\\right)", wrap: "\\ln\\left(#\\right)", cursorLeft: 1 },
      { label: "log", latex: "\\log\\left(\\right)", wrap: "\\log\\left(#\\right)", cursorLeft: 1},
      { label: "logₓ", latex: "\\log_{}\\left(\\right)", wrap: "\\log_{}\\left(#\\right)", cursorLeft: 3 , customRender: true},
      { label: "eˣ", latex: "e^{}", wrap: "e^{#}", cursorLeft: 1 , customRender: true},
      { label: "π", latex: "\\pi" },
      { label: "∞", latex: "\\infty" },
    ],
  },
  {
    title: "Greek & Symbols",
    icon: "α",
    buttons: [
      { label: "α", latex: "\\alpha" },
      { label: "β", latex: "\\beta" },
      { label: "γ", latex: "\\gamma" },
      { label: "δ", latex: "\\delta" },
      { label: "θ", latex: "\\theta" },
      { label: "λ", latex: "\\lambda" },
      { label: "μ", latex: "\\mu" },
      { label: "σ", latex: "\\sigma" },
      { label: "φ", latex: "\\phi" },
      { label: "ω", latex: "\\omega" },
      { label: "≤", latex: "\\le" },
      { label: "≥", latex: "\\ge" },
      { label: "≠", latex: "\\ne" },
      { label: "≈", latex: "\\approx" },
      { label: "→", latex: "\\to" },
      { label: "∈", latex: "\\in" },
    ],
  },
  {
    title: "Brackets",
    icon: "[ ]",
    buttons: [
      { label: "( )", latex: "\\left(\\right)", wrap: "\\left(#\\right)", cursorLeft: 1 },
      { label: "[ ]", latex: "\\left[\\right]", wrap: "\\left[#\\right]", cursorLeft: 1 },
      { label: "{ }", latex: "\\left\\{\\right\\}", wrap: "\\left\\{#\\right\\}", cursorLeft: 1},
      { label: "⌊ ⌋", latex: "\\lfloor\\rfloor", wrap: "\\lfloor#\\rfloor", cursorLeft: 1},
      { label: "⌈ ⌉", latex: "\\lceil\\rceil", wrap: "\\lceil#\\rceil", cursorLeft: 1 },
],
  },
];

export function App() {
  const mathFieldRef = useRef<HTMLDivElement>(null);
  const mathFieldInstance = useRef<any>(null);
  const syncingLatexPreview = useRef(false);
  const cursorRepeatTimeout = useRef<number | null>(null);
  const cursorRepeatInterval = useRef<number | null>(null);
  const [latexOutput, setLatexOutput] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeCategory, setActiveCategory] = useState(0);
  const [isMobile] = useState(() =>
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 0 && window.matchMedia("(max-width: 768px)").matches)
  );
  const [mqLoaded, setMqLoaded] = useState(false);
  const [mqError, setMqError] = useState(false);
  const [latexError, setLatexError] = useState<string | null>(null);

  useEffect(() => {
    // Hide the loading spinner
    const loader = document.getElementById("root-loader");
    if (loader) loader.classList.add("hidden");
    setTimeout(() => loader?.remove(), 500);

    const initMathQuill = () => {
      if (window.MathQuill && mathFieldRef.current) {
        try {
          const MQ = window.MathQuill.getInterface(2);
          mathFieldInstance.current = MQ.MathField(mathFieldRef.current, {
            spaceBehavesLikeTab: true,
            handlers: {
              edit: function () {
                if (mathFieldInstance.current && !syncingLatexPreview.current) {
                  const value = getOutputLatex(mathFieldInstance.current);
                  setLatexOutput(value);
                  setLatexError(validateLatex(value));
                }
              },
            },
          });

          // MathQuill uses an internal textarea to receive keyboard input.
          // Make that native input target mobile-keyboard friendly.
          const mobileTextarea = mathFieldRef.current.querySelector("textarea") as HTMLTextAreaElement | null;
          if (mobileTextarea) {
            mobileTextarea.inputMode = "text";
            mobileTextarea.enterKeyHint = "done";
            mobileTextarea.autocapitalize = "sentences";
            mobileTextarea.autocomplete = "off";
            mobileTextarea.autocorrect = false;
            mobileTextarea.spellcheck = false;
            mobileTextarea.style.fontSize = "16px";

            let composing = false;
            let composingText = "";

            mobileTextarea.addEventListener("compositionstart", () => {
              composing = true;
              composingText = "";
            });

            mobileTextarea.addEventListener("compositionend", () => {
              composing = false;
              const text = composingText || mobileTextarea.value;
              composingText = "";
              mobileTextarea.value = "";
              if (text && mathFieldInstance.current) {
                mathFieldInstance.current.typedText(text);
              }
            });

            mobileTextarea.addEventListener("compositionupdate", (event: CompositionEvent) => {
              composingText = event.data || "";
            });

            mobileTextarea.addEventListener("input", (event) => {
              if (composing || (event as InputEvent).isComposing) return;

              const text = mobileTextarea.value;
              mobileTextarea.value = "";
              if (text && mathFieldInstance.current) {
                mathFieldInstance.current.typedText(text);
              }
            }, true);
          }

          setMqLoaded(true);
          // Auto-focus the math field so user can type immediately
          setTimeout(() => {
            mathFieldInstance.current?.focus();
          }, 150);
        } catch (e) {
          console.error("MathQuill init error:", e);
          setMqError(true);
        }
      }
    };

    if (window.MathQuill) {
      initMathQuill();
    } else {
      let attempts = 0;
      const interval = setInterval(() => {
        attempts++;
        if (window.MathQuill) {
          clearInterval(interval);
          initMathQuill();
        } else if (attempts > 50) {
          clearInterval(interval);
          setMqError(true);
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, []);

  const writeMath = useCallback(
    (latex: string, wrap?: string, cursorLeft: number = 0, wrapCursorLeft: number = 0) => {
      const mf = mathFieldInstance.current;
      if (!mf) return;

      const selected = getSelectedLatex(mf);

      if (selected && wrap) {
        // Selection exists and we have a wrap template — wrap the selection
        mf.keystroke("Backspace"); // delete the selection
        const wrapped = wrap.replace("#", selected);
        mf.write(wrapped);
        // Optionally move cursor (e.g. into denominator for fractions)
        for (let i = 0; i < wrapCursorLeft; i++) {
          mf.keystroke("Left");
        }
      } else {
        // No selection — just insert and position cursor
        mf.write(latex);
        for (let i = 0; i < cursorLeft; i++) {
          mf.keystroke("Left");
        }
      }

      mf.focus();
    },
    []
  );

  const handleBackspace = useCallback(() => {
    if (!mathFieldInstance.current) return;
    mathFieldInstance.current.keystroke("Backspace");
    mathFieldInstance.current.focus();
  }, []);

  const handleClear = useCallback(() => {
    if (!mathFieldInstance.current) return;
    mathFieldInstance.current.latex("");
    mathFieldInstance.current.focus();
    setLatexOutput("");
    setLatexError(null);
  }, []);

  const handleMoveCursor = useCallback((direction: "Left" | "Right") => {
    if (!mathFieldInstance.current) return;
    mathFieldInstance.current.keystroke(direction);
    mathFieldInstance.current.focus();
  }, []);

  const stopCursorRepeat = useCallback(() => {
    if (cursorRepeatTimeout.current !== null) {
      window.clearTimeout(cursorRepeatTimeout.current);
      cursorRepeatTimeout.current = null;
    }
    if (cursorRepeatInterval.current !== null) {
      window.clearInterval(cursorRepeatInterval.current);
      cursorRepeatInterval.current = null;
    }
  }, []);

  const startCursorRepeat = useCallback((direction: "Left" | "Right") => {
    stopCursorRepeat();
    handleMoveCursor(direction);
    cursorRepeatTimeout.current = window.setTimeout(() => {
      cursorRepeatInterval.current = window.setInterval(() => {
        handleMoveCursor(direction);
      }, 45);
    }, 300);
  }, [handleMoveCursor, stopCursorRepeat]);

  useEffect(() => stopCursorRepeat, [stopCursorRepeat]);

  const handleLatexChange = useCallback((value: string) => {
    setLatexOutput(value);
    setLatexError(validateLatex(value));

    if (value === "" && mathFieldInstance.current) {
      syncingLatexPreview.current = true;
      mathFieldInstance.current.latex("");
      syncingLatexPreview.current = false;
    }
  }, []);

  const handleShowLatex = useCallback(() => {
    const error = validateLatex(latexOutput);
    setLatexError(error);

    const mf = mathFieldInstance.current;
    if (!mf || error) return;

    try {
      syncingLatexPreview.current = true;
      mf.latex(normalizeMathQuillLatex(latexOutput));
      syncingLatexPreview.current = false;
      const rendered = getOutputLatex(mf).trim();
      if (!rendered) {
        setLatexError("This LaTeX could not be rendered by the math editor.");
        return;
      }
      mf.focus();
    } catch (_error) {
      syncingLatexPreview.current = false;
      setLatexError("This LaTeX could not be rendered by the math editor.");
    }
  }, [latexOutput]);

  const handleCopy = useCallback(async () => {
    const latex = latexOutput;
    try {
      await navigator.clipboard.writeText(latex);
    } catch {
      const el = document.createElement("textarea");
      el.value = latex;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [latexOutput]);

  const renderButtonLabel = (btn: ButtonDef) => {
    if (!btn.customRender) return <span>{btn.label}</span>;

    switch (btn.label) {
      case "∫":
        return (
          <span className="relative grid h-9 w-5 place-items-center">
            <span className="translate-x-[-2px] text-xl leading-none">∫</span>
            <span className="absolute right-0 top-[1px]">
              <SmallBox />
            </span>
            <span className="absolute bottom-[1px] right-0">
              <SmallBox />
            </span>
          </span>
        );

      case "∫ dx":
        return (
          <span className="flex items-center gap-[3px]">
            <span className="text-xl leading-none">∫</span>
            <span className="mt-[2px]">
              <BigBox />
            </span>
            <span>dx</span>
          </span>
        );
        
      case "|x|":
        return (
          <span className="flex items-center gap-[3px]">

            <span>|</span>
            <span className="mt-[3.5px]"> 
            <BigBox/>
            </span>
            <span>|</span>
          </span>
        );

      case "n!":
        return (
          <span className="flex items-center gap-[3px]">

          <span className="mt-[2px]">
          <BigBox />
          </span>
            <span>!</span>
          </span>
        );
      
      case "logₓ":
        return (
          <span className="flex items-center gap-[3px]">

            <span>log</span>
              <span className="relative -top-[-6px] -right-[-2px]">
              <SmallBox />
          </span>
          </span>
        );
      case "eˣ":
        return (
          <span className="flex items-center gap-[2px]">

            <span>e</span>
              <span className="mt-[-13px]">
              <SmallBox />
          </span>
          </span>
        );
      
      case "lim→n":
        return (
          <span className="flex items-center gap-[2px]">

            <span>lim→</span>
              <span className="relative -top-[-1px] -right-[1px]">
              <MediumBox />
          </span>
          </span>
        );
      case "√":
        return (
          <span className="flex items-center gap-[2px]">
            <span className="text-lg">√</span>
            <BigBox />
          </span>
        );
      case "³√":
        return (
          <span className="flex items-center gap-[1px]">
            <span className="text-[0.65em] relative -top-[5px] -right-[2px]">3</span>
            <span className="text-lg">√</span>
            <BigBox />
          </span>
        );
      case "ⁿ√":
        return (
          <span className="flex items-center gap-[1px]">
            <span className="relative -top-[5px] -right-[1px]">
              <SmallBox />
            </span>
            <span className="text-lg">√</span>
            <BigBox />
          </span>
        );
      case "x²":
        return (
          <span className="flex items-start gap-[1px]">
            <span className="mt-[4px]">
              <BigBox />
            </span>
            <span className="text-[0.7em] font-semibold">2</span>
          </span>
        );
      case "x³":
        return (
          <span className="flex items-start gap-[1px]">
            <span className="mt-[4px]">
              <BigBox />
            </span>
            <span className="text-[0.7em] font-semibold">3</span>
          </span>
        );
      case "xⁿ":
        return (
          <span className="flex items-start gap-[1px]">
            <span className="mt-[4px]">
              <BigBox />
            </span>
            <span className="relative -top-[5px]">
              <SmallBox />
            </span>
          </span>
        );
      case "a/b":
        return (
          <span className="flex flex-col items-center leading-none gap-[2px]">
            <MediumBox />
            <span className="w-6 h-[2px] bg-current rounded-full" />
            <MediumBox />
          </span>
        );
      default:
        return <span>{btn.label}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0c0c18] via-[#141428] to-[#0f1a2e] flex flex-col items-center p-3 sm:p-6 md:p-8">
      <div className="w-full max-w-3xl space-y-4">
        {/* Math Input Field */}
        <div className="relative group">
          <div className="absolute -inset-[2px] bg-gradient-to-r from-indigo-500/40 via-blue-500/40 to-violet-500/40 rounded-2xl blur-md opacity-60 group-hover:opacity-80 transition-opacity duration-500" />
          <div className="relative bg-[#181830] rounded-2xl p-[3px]">
            <div
              className="bg-white rounded-[13px] shadow-inner math-field-white-box"
              role="region"
              aria-label="Scrollable math editor"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                  event.preventDefault();
                  event.currentTarget.scrollBy({
                    left: event.key === "ArrowLeft" ? -80 : 80,
                    behavior: "smooth",
                  });
                }
              }}
              onWheel={(event) => {
                if (event.shiftKey && event.deltaY !== 0) {
                  event.currentTarget.scrollLeft += event.deltaY;
                }
              }}
              onPointerDown={(event) => {
                if (event.pointerType === "touch") {
                  mathFieldInstance.current?.focus();
                }
              }}
            >
              {mqError ? (
                <div className="min-h-[100px] flex items-center justify-center p-6 text-center">
                  <div>
                    <p className="text-red-500 font-semibold mb-1">⚠️ MathQuill failed to load</p>
                    <p className="text-slate-500 text-sm">Check your internet connection and refresh</p>
                  </div>
                </div>
              ) : !mqLoaded ? (
                <div className="min-h-[100px] flex items-center justify-center p-6">
                  <div className="flex items-center gap-3 text-slate-400">
                    <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-20" />
                      <path d="M12 2a10 10 0 019.95 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    Initializing math editor...
                  </div>
                </div>
              ) : null}
              <div
                ref={mathFieldRef}
                className="math-field-container"
                style={{
                  minHeight: mqLoaded ? "100px" : mqError ? "0" : "0",
                  fontSize: "1.8rem",
                  padding: mqLoaded ? "24px 20px 20px 20px" : "0",
                  display: mqLoaded ? "block" : mqError ? "none" : "block",
                }}
              />
            </div>
          </div>
        </div>

        {/* LaTeX Output */}
        <div className="bg-[#13132a]/80 backdrop-blur-sm rounded-xl border border-slate-700/40 px-2 pt-0 pb-3 sm:pb-4 animate-fadeIn">
          <div className="mb-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              LaTeX
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-start">
            <textarea
              value={latexOutput}
              onChange={(event) => handleLatexChange(event.target.value)}
              rows={isMobile ? 2 : 3}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-1p-ignore
              placeholder="Enter or paste LaTeX here"
              className={`min-w-0 flex-1 h-[72px] sm:h-[100px] sm:min-h-[100px] resize-none sm:resize-y rounded-lg border bg-[#0d0d20] p-1 text-sm font-mono leading-relaxed text-emerald-400/90 outline-none transition-colors ${
                latexError
                  ? "border-red-500/70 focus:border-red-400"
                  : "border-slate-700/50 focus:border-indigo-500/70"
              }`}
            />
            <div className="flex w-full sm:w-[118px] shrink-0 flex-row sm:flex-col gap-2">
              <button
                onClick={handleCopy}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 text-xs font-bold text-indigo-300 transition-colors hover:bg-indigo-500/20"
              >
                {copied ? (
                  <>
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Copied!
                  </>
                ) : (
                  <>
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                    </svg>
                    Copy
                  </>
                )}
              </button>
              <button
                onClick={handleShowLatex}
                disabled={Boolean(latexError)}
                className="h-9 w-full rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 text-xs font-bold text-indigo-300 transition-colors hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Show in editor
              </button>
            </div>
          </div>
          {latexError && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-400" role="alert">
              <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              {latexError}
            </p>
          )}
        </div>

        {/* Category Tabs */}
        <div className="flex w-full items-center gap-1.5">
          <div className={`flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide ${isMobile ? "justify-start" : "justify-center"}`}>
            {categories.map((cat, i) => (
              <button
                key={cat.title}
                onClick={() => setActiveCategory(i)}
                className={`flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all duration-200 ${
                  activeCategory === i
                    ? "bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 shadow-md shadow-indigo-500/5"
                    : "bg-[#16162e]/60 text-slate-500 border border-transparent hover:bg-[#1e1e38] hover:text-slate-400"
                }`}
              >
                <span className="text-base sm:text-lg">{cat.icon}</span>
                {!isMobile && <span>{cat.title}</span>}
              </button>
            ))}
          </div>

          {isMobile && (
            <div className="flex shrink-0 items-center gap-1 pb-1">
              <button
                type="button"
                aria-label="Move cursor left"
                onPointerDown={(event) => {
                  event.preventDefault();
                  startCursorRepeat("Left");
                }}
                onPointerUp={stopCursorRepeat}
                onPointerCancel={stopCursorRepeat}
                onPointerLeave={stopCursorRepeat}
                onContextMenu={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (event.detail === 0) handleMoveCursor("Left");
                }}
                className="grid h-10 w-10 place-items-center rounded-xl border border-slate-700/40 bg-[#16162e]/80 text-slate-300 active:scale-95"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Move cursor right"
                onPointerDown={(event) => {
                  event.preventDefault();
                  startCursorRepeat("Right");
                }}
                onPointerUp={stopCursorRepeat}
                onPointerCancel={stopCursorRepeat}
                onPointerLeave={stopCursorRepeat}
                onContextMenu={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (event.detail === 0) handleMoveCursor("Right");
                }}
                className="grid h-10 w-10 place-items-center rounded-xl border border-slate-700/40 bg-[#16162e]/80 text-slate-300 active:scale-95"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Keyboard Buttons */}
        <div className="bg-[#12122a]/70 backdrop-blur-sm rounded-2xl border border-slate-800/50 p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xl text-slate-400">{categories[activeCategory].icon}</span>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              {categories[activeCategory].title}
            </h3>
            <div className="flex-1 h-px bg-gradient-to-r from-slate-800/60 to-transparent" />
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5 sm:gap-2">
            {categories[activeCategory].buttons.map((btn, j) => (
              <button
                key={`${activeCategory}-${j}`}
                onClick={() =>
                  writeMath(btn.latex, btn.wrap, btn.cursorLeft, btn.wrapCursorLeft)
                }
                className="group relative overflow-hidden rounded-xl px-2 py-3 sm:py-3.5 text-sm sm:text-base font-medium
                  bg-[#1e1e3a] hover:bg-[#2a2a50]
                  text-slate-300 hover:text-white
                  border border-slate-700/30 hover:border-indigo-500/40
                  hover:shadow-lg hover:shadow-indigo-500/5
                  transition-all duration-150 ease-out
                  hover:-translate-y-0.5
                  active:translate-y-0 active:scale-95"
              >
                <div className="absolute inset-0 bg-gradient-to-t from-indigo-500/[0.03] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <span className="relative z-10 flex items-center justify-center min-h-[24px]">
                  {renderButtonLabel(btn)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Control Buttons */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            onClick={handleBackspace}
            className="group relative overflow-hidden rounded-xl py-3 sm:py-4 text-sm sm:text-base font-bold
              bg-red-500/[0.07] text-red-400 hover:text-red-300
              border border-red-500/15 hover:border-red-500/35
              hover:shadow-lg hover:shadow-red-500/5 hover:bg-red-500/[0.12]
              transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            <span className="relative z-10 flex items-center justify-center gap-1.5">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414-6.414A2 2 0 0110.828 5H19a2 2 0 012 2v10a2 2 0 01-2 2h-8.172a2 2 0 01-1.414-.586L3 12z" />
              </svg>
              <span className="hidden sm:inline">DELETE</span>
              <span className="sm:hidden">DEL</span>
            </span>
          </button>

          <button
            onClick={handleClear}
            className="group relative overflow-hidden rounded-xl py-3 sm:py-4 text-sm sm:text-base font-bold
              bg-amber-500/[0.07] text-amber-400 hover:text-amber-300
              border border-amber-500/15 hover:border-amber-500/35
              hover:shadow-lg hover:shadow-amber-500/5 hover:bg-amber-500/[0.12]
              transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            <span className="relative z-10 flex items-center justify-center gap-1.5">
              <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              CLEAR
            </span>
          </button>

          <button
            onClick={handleCopy}
            className="group relative overflow-hidden rounded-xl py-3 sm:py-4 text-sm sm:text-base font-bold
              bg-indigo-500/[0.07] text-indigo-400 hover:text-indigo-300
              border border-indigo-500/15 hover:border-indigo-500/35
              hover:shadow-lg hover:shadow-indigo-500/5 hover:bg-indigo-500/[0.12]
              transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            <span className="relative z-10 flex items-center justify-center gap-1.5">
              {copied ? (
                <>
                  <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  COPIED!
                </>
              ) : (
                <>
                  <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                  </svg>
                  <span className="hidden sm:inline">COPY LATEX</span>
                  <span className="sm:hidden">COPY</span>
                </>
              )}
            </span>
          </button>
        </div>

        {/* Footer */}
        <div className="fixed bottom-0 left-1/2 z-50 -translate-x-1/2 pb-2 pt-4 text-center">
          <p className="whitespace-nowrap text-[13px] text-slate-500/60">
            Powered by MathQuill · Developer: Parsa
          </p>
        </div>
      </div>
    </div>
  );
}
