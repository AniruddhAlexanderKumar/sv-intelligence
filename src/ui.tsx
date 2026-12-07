import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Button({variant = 'primary', size, className = '', ...props}: ButtonHTMLAttributes<HTMLButtonElement> & {variant?:'primary'|'secondary';size?:'sm'}) {
  return <button className={`rounded-md font-medium disabled:opacity-50 ${size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2'} ${variant === 'primary' ? 'bg-blue-700 text-white hover:bg-blue-800' : 'border border-slate-300 bg-white dark:border-zinc-700 dark:bg-zinc-900'} ${className}`} {...props} />;
}
export function Card({className,children}: {className?:string;children:ReactNode}) {
  return <div className={`min-w-0 rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${className ?? ''}`}>{children}</div>;
}
const field = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950';
export function Input(props: InputHTMLAttributes<HTMLInputElement>) { return <input className={field} {...props} />; }
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) { return <select className={field} {...props} />; }
export function Spinner({label}:{label:string}) { return <p role="status" className="p-4 text-sm">{label}…</p>; }
