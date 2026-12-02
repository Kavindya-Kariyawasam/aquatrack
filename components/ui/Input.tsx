import { InputHTMLAttributes, forwardRef, useId } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, type = "text", id, ...props }, ref) => {
    const generatedId = useId();
    const fieldId = id ?? generatedId;

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={fieldId}
            className="block text-sm font-medium text-slate-700 dark:text-gray-300 mb-2"
          >
            {label}
          </label>
        )}
        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          type={type}
          className={cn(
            "input-field w-full",
            error &&
              "border-red-500 focus:border-red-500 focus:ring-red-500/20",
            className,
          )}
          ref={ref}
          {...props}
        />
        {error && <p className="mt-1 text-sm text-red-400">{error}</p>}
      </div>
    );
  },
);

Input.displayName = "Input";

export default Input;
